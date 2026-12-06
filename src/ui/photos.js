// Photo thumbnails, full-size viewer and the photo picker used by the 記帳 / 需求 forms
import { getPhoto, savePhoto } from "../store.js";
import { compressPhoto } from "../photo-compress.js";
import { esc } from "../utils.js";
import { sheet, toast } from "./sheet.js";

export const MAX_PHOTOS = 3;

// Read-only thumbnails; images are filled in later by hydratePhotos()
export const thumbs = (ids = []) =>
  ids.length
    ? `<div class="thumbs">${ids.map((id) => `<button class="thumb" data-view-photo="${esc(id)}" aria-label="查看照片"><img data-photo="${esc(id)}" alt=""></button>`).join("")}</div>`
    : "";

// Load every not-yet-loaded <img data-photo> under root (each photo is fetched once, then cached)
export function hydratePhotos(root) {
  root.querySelectorAll("img[data-photo]:not([src])").forEach(async (img) => {
    const data = await getPhoto(img.dataset.photo);
    if (data) img.src = data;
    else img.closest(".thumb")?.classList.add("missing");
  });
}

export function viewPhoto(id) {
  sheet("照片", `<img class="bigphoto" data-photo="${esc(id)}" alt="照片">`, (root) => hydratePhotos(root));
}

/* ---------- picker inside a form ---------- */
export const photoField = () => `<div class="f"><span>照片（選填，最多 ${MAX_PHOTOS} 張）</span>
  <div class="thumbs edit" id="fPhotos"></div>
  <input type="file" id="fPhotoIn" accept="image/*" multiple hidden></div>`;

// Keeps new photos in memory until the form is saved, so cancelling uploads nothing.
// Returns commit() → { ids, removed }: uploads the new ones and lists the existing ones taken out.
export function wirePhotoField(root, initialIds = []) {
  const box = root.querySelector("#fPhotos");
  const input = root.querySelector("#fPhotoIn");
  let items = initialIds.map((id) => ({ id }));
  let busy = false;

  const render = () => {
    box.innerHTML = items.map((it, i) => `<span class="thumb">
        <img ${it.id ? `data-photo="${esc(it.id)}"` : `src="${it.data}"`} alt="">
        <button type="button" class="thumb-x" data-i="${i}" aria-label="移除這張照片">✕</button></span>`).join("")
      + (items.length < MAX_PHOTOS ? `<button type="button" class="thumb add" id="fPhotoAdd">${busy ? "處理中…" : "＋ 照片"}</button>` : "");
    hydratePhotos(box);
  };
  box.addEventListener("click", (e) => {
    const x = e.target.closest(".thumb-x");
    if (x) {
      items.splice(+x.dataset.i, 1);
      return render();
    }
    if (e.target.closest("#fPhotoAdd") && !busy) input.click();
  });
  input.addEventListener("change", async () => {
    const files = [...input.files].slice(0, MAX_PHOTOS - items.length);
    input.value = "";
    if (!files.length) return;
    busy = true;
    render();
    for (const f of files) {
      try {
        items.push(await compressPhoto(f));
      } catch (err) {
        toast(err.message);
      }
    }
    busy = false;
    render();
  });
  render();

  return {
    isBusy: () => busy,
    async commit() {
      const ids = [];
      for (const it of items) ids.push(it.id || (await savePhoto(it)));
      return { ids, removed: initialIds.filter((id) => !ids.includes(id)) };
    },
  };
}
