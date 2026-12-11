/**
 * =====================================================================
 *  CONFIGURAÇÃO DA PLATAFORMA CAIOSYSTEM
 * =====================================================================
 *  Este é o ÚNICO arquivo que precisa ser editado para colocar o site
 *  no ar. Veja o README.md, seção "Configuração".
 *
 *  SEGURANÇA:
 *   - Use aqui SOMENTE a chave pública "anon" do Supabase. Ela foi feita
 *     para ficar no navegador; a proteção dos dados é feita pelas
 *     políticas RLS do banco (database/schema.sql).
 *   - NUNCA coloque a chave "service_role" neste arquivo ou em qualquer
 *     arquivo do frontend. Ela só deve existir nos "Secrets" das Edge
 *     Functions do Supabase.
 *
 *  Campos de contato vazios ('') simplesmente não são exibidos no site.
 *  Preencha somente com informações reais.
 * =====================================================================
 */
export const CONFIG = {
  /** URL do projeto Supabase. Ex.: 'https://abcdefghijk.supabase.co' */
  supabaseUrl: "https://hxznxsjpzjvsmcdxzlit.supabase.co",

  /** Chave pública (anon / publishable) do projeto Supabase. */
  supabaseAnonKey: "sb_publishable_jl35iN4i7Gg3DC4CtsnINg_JftIgLiY",

  /** URL pública do site, sem barra no final. Ex.: 'https://www.caiosystem.com.br' */
  siteUrl: "",

  company: {
    name: "CaioSystem",
    fullName: "CaioSystem — Tecnologia & Soluções",
    slogan: "Transformando desafios em soluções inteligentes.",

    /** E-mail comercial exibido no site. */
    email: "",

    /** WhatsApp somente com números, incluindo DDI 55 e DDD. Ex.: '5511999999999' */
    whatsapp: "5521985072328",

    /** Telefone formatado para exibição. Ex.: '(11) 99999-9999' */
    phoneDisplay: "(21) 98507-2328",

    /** Endereço ou cidade/UF de atendimento (opcional). */
    address: "",

    /** Link do Google Maps (opcional). */
    mapsUrl: "",

    /** Horário de atendimento. Ex.: 'Segunda a sexta, das 9h às 18h' */
    businessHours: "",

    /** CNPJ (opcional, exibido no rodapé). */
    document: "",

    /** Redes sociais — URLs completas. Deixe '' para ocultar. */
    socials: {
      instagram: "",
      linkedin: "",
      github: "",
      facebook: "",
      youtube: "",
    },
  },

  /** Mensagem padrão ao abrir o WhatsApp a partir do site. */
  whatsappMessage:
    "Olá! Vim pelo site da CaioSystem e gostaria de conversar sobre um projeto.",

  /** Google Analytics 4 (opcional). Ex.: 'G-XXXXXXXXXX'. Vazio = desativado. */
  gaMeasurementId: "",

  /** Limites de upload (devem ser iguais ou menores que os do Storage). */
  uploads: {
    leadMaxFiles: 5,
    leadMaxMB: 10,
    projectMaxMB: 25,
  },

  /** Edge Function de administração de usuários (convites e banimento). */
  functions: {
    adminUsers: "admin-users",
  },
};

export const isSupabaseConfigured = Boolean(
  CONFIG.supabaseUrl && CONFIG.supabaseAnonKey,
);
