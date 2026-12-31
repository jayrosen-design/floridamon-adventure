// The photographer's album: photos stay in this browser, on this device, and are sent nowhere.
const MOST = 80; // as many photos as fit on the card of the camera
const asked = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); // eslint-disable-line no-param-reassign

export default class Album {
  constructor() { this.photos = []; this.base = null; }

  get full() { return this.photos.length >= MOST; }

  get most() { return MOST; }

  /** Reads what is kept. Without storage the photos last until the page is closed. */
  load() {
    this.loading ??= (async () => {
      try {
        const open = indexedDB.open('floridamon-photos', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('photos', { keyPath: 'id' });
        this.base = await asked(open);
        this.photos.push(...await asked(this.table('readonly').getAll()));
        this.photos.sort((a, b) => b.id - a.id);
      } catch { this.base = null; }
    })();
    return this.loading;
  }

  table(mode) { return this.base.transaction('photos', mode).objectStore('photos'); }

  async add(blob, what) {
    await this.load();
    const photo = { ...what, blob, id: Date.now() };
    this.photos.unshift(photo);
    if (this.base) try { await asked(this.table('readwrite').put(photo)); } catch { this.lost = true; } // the disk may be full
    return photo;
  }

  async remove(photo) {
    this.photos.splice(this.photos.indexOf(photo), 1);
    if (this.base) try { await asked(this.table('readwrite').delete(photo.id)); } catch { /* it comes back next time */ }
  }
}
