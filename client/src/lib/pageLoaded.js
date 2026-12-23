// Resolves once the page and the pictures in its first view have finished loading. Extras such as
// fonts and animation code wait for it, so they never slow down the first view.
export const pageLoaded = () => new Promise((done) => {
  if (document.readyState === 'complete') done();
  else window.addEventListener('load', done, { once: true });
});
