/*
 * CaioSystem — aplica o tema salvo ANTES de a página ser desenhada,
 * evitando que ela pisque no tema errado. Script clássico (não módulo),
 * carregado no <head> de todas as páginas. O padrão é o modo escuro.
 * A preferência fica só no navegador do visitante (localStorage).
 */
(function () {
  var theme = 'dark';
  try { if (localStorage.getItem('caiosystem-theme') === 'light') theme = 'light'; } catch (e) { /* armazenamento bloqueado */ }
  document.documentElement.setAttribute('data-theme', theme);
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'light' ? '#f5f6fb' : '#050816');
})();
