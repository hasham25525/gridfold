/** Where the reader's choice of light or dark is kept. */
export const SCHEME_KEY = 'color-scheme';

/**
 * Runs in `<head>` before anything is drawn: it adds the `<meta name="color-scheme">` tag the
 * stylesheet reads, filled in with the reader's stored choice. It is kept tiny and does not wait
 * for a bundle. The tag is made here, not written in the layout, because React would put a second
 * one beside any tag whose content a script had changed.
 */
export const SCHEME_SCRIPT = `(function(){var m=document.createElement('meta'),v=null;m.name='color-scheme';try{v=localStorage.getItem('${SCHEME_KEY}')}catch(e){}m.content=v==='light'||v==='dark'?v:'light dark';document.head.appendChild(m)})()`;
