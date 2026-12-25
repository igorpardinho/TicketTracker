import { api, pedir } from "./api";
import { memoria } from "./memoria";
import { aberturas, respostas } from "./rascunhos";
import type { Usuario } from "./rotas";

class Sessao {
  usuario = $state<Usuario | null>(null);
  estado = $state<"carregando" | "pronta" | "sem-conexao">("carregando");
  // Muda a cada entrada ou saída, para uma consulta antiga não desfazer a mais nova.
  #versao = 0;

  // Pergunta à API quem está logado. Com a tela já aberta, uma falha de rede não muda nada.
  async carregar() {
    const versao = this.#versao;
    const { dados, falha } = await pedir(api.auth.eu.get());
    if (versao !== this.#versao) return;
    if (dados) this.assumir(dados);
    else if (falha?.status === 401) this.venceu();
    else if (this.estado !== "pronta") this.estado = "sem-conexao";
  }

  // Devolve a falha, ou null se deu certo.
  async entrar(email: string, senha: string) {
    const { dados, falha } = await pedir(api.auth.login.post({ email, senha }));
    if (dados) this.assumir(dados);
    return falha;
  }

  // Devolve o texto do erro, ou null se deu certo.
  async sair() {
    const { falha } = await pedir(api.auth.logout.post());
    if (!falha) {
      this.esquecerTudo();
      this.venceu();
    }
    return falha?.texto ?? null;
  }

  // A API não reconhece mais a sessão.
  venceu() {
    this.#versao += 1;
    memoria.pertence(null);
    this.usuario = null;
    this.estado = "pronta";
  }

  // Apaga também o que ainda não foi enviado, que sobrevive a uma sessão vencida.
  esquecerTudo() {
    respostas.apagarTudo();
    aberturas.apagarTudo();
    memoria.pertence(null);
  }

  // A API acabou de confirmar quem está na sessão.
  assumir(usuario: Usuario) {
    this.#versao += 1;
    memoria.pertence(usuario.id);
    this.usuario = usuario;
    this.estado = "pronta";
  }
}

export const sessao = new Sessao();
