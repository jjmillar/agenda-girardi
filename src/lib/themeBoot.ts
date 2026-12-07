// Sin imports: lo usa el layout raíz, que corre en el servidor.
/** Se ejecuta en el <head> antes del primer pintado (S5): mismo resultado que applyTheme, sin esperar a React. */
export const THEME_BOOT = `try{var t=JSON.parse(localStorage.getItem('ag.theme')||'"light"');if(t==='system')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';if(t!=='dark')t='light';document.documentElement.dataset.theme=t;var m=document.querySelector('meta[name="theme-color"]');if(m)m.setAttribute('content',t==='dark'?'#0d1524':'#f4f7fc')}catch(e){document.documentElement.dataset.theme='light'}`
