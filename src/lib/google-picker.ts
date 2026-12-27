import type { PickerAccess } from "./sheets";

const sheetsMime = "application/vnd.google-apps.spreadsheet";
let loading: Promise<void> | undefined;

export function loadPicker() {
  if (window.google?.picker) return Promise.resolve();
  if (loading) return loading;
  loading = new Promise<void>((resolve, reject) => {
    const fail = () => reject(new Error("picker"));
    const timer = window.setTimeout(fail, 18000);
    function init() {
      window.gapi.load("picker", {
        callback: () => { clearTimeout(timer); resolve(); },
        onerror: fail, timeout: 12000, ontimeout: fail,
      });
    }
    if (window.gapi) return init();
    const script = document.createElement("script");
    script.src = "https://apis.google.com/js/api.js";
    script.async = true;
    script.onerror = fail;
    script.onload = init;
    document.head.appendChild(script);
  }).catch(error => { loading = undefined; throw error; });
  return loading;
}

export function showPicker(access: PickerAccess, onFinish: (id: string | null, failed: boolean) => void) {
  const picker = google.picker;
  const view = new picker.DocsView(picker.ViewId.SPREADSHEETS)
    .setMimeTypes(sheetsMime).setMode(picker.DocsViewMode.LIST);
  const builder = new picker.PickerBuilder()
    .setTitle("Pilih spreadsheet usaha")
    .setAppId(access.appId)
    .setOAuthToken(access.token)
    .setOrigin(window.location.origin)
    .setSelectableMimeTypes(sheetsMime)
    .addView(view)
    .setCallback(result => {
      if (result.action === picker.Action.PICKED) {
        const file = result.docs?.[0];
        dialog.dispose();
        onFinish(file?.id ?? null, !file?.id);
      } else if (result.action === picker.Action.CANCEL || result.action === picker.Action.ERROR) {
        dialog.dispose();
        onFinish(null, result.action === picker.Action.ERROR);
      }
    });
  if (access.apiKey) builder.setDeveloperKey(access.apiKey);
  const dialog = builder.build();
  dialog.setVisible(true);
  return () => dialog.dispose();
}
