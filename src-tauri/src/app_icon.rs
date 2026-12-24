//! Dotflex's x_x mark for the tray and application windows.
use tauri::{image::Image, AppHandle, Manager, WebviewWindow};

fn icon(size: u32) -> Option<Image<'static>> {
    let bytes: &[u8] = if size == 32 {
        include_bytes!("../icons/32x32.png")
    } else {
        include_bytes!("../icons/128x128.png")
    };
    let rgba = image::load_from_memory_with_format(bytes, image::ImageFormat::Png).ok()?.into_rgba8();
    let (width, height) = rgba.dimensions();
    Some(Image::new_owned(rgba.into_raw(), width, height))
}

pub fn apply(app: &AppHandle) {
    if let (Some(tray), Some(image)) = (app.tray_by_id(crate::TRAY_ID), icon(32)) {
        let _ = tray.set_icon(Some(image));
    }
    if let Some(image) = icon(128) {
        for window in app.webview_windows().into_values() {
            let _ = window.set_icon(image.clone());
        }
    }
}

pub fn apply_to(window: &WebviewWindow) {
    if let Some(image) = icon(128) {
        let _ = window.set_icon(image);
    }
}
