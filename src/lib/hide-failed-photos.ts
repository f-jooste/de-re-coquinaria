// Run by every page before its body, as built pages show cards that React never wakes. A failed Hero Photo
// is hidden rather than removed, so it uncovers the letter tile without upsetting hydration,
// and the element beside it is shown to carry its name.
export const HIDE_FAILED_PHOTOS = `document.addEventListener('error', function (event) {
  var target = event.target;
  if (target && target.matches && target.matches('.photo-tile img')) {
    target.setAttribute('data-failed', '');
    var name = target.nextElementSibling;
    if (name) name.removeAttribute('hidden');
  }
}, true);`;
