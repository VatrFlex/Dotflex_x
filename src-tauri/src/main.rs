// Prevents an additional console window on Windows in release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(pos) = args.iter().position(|a| a == dotflex_lib::GUARDIAN_FLAG) {
        if let Some(pid) = args.get(pos + 1).and_then(|p| p.parse::<u32>().ok()) {
            dotflex_lib::run_guardian(pid);
        }
        return;
    }
    if let Some(pos) = args.iter().position(|a| a == dotflex_lib::WINKEY_FLAG) {
        dotflex_lib::run_win_key_helper(&args[pos + 1..]);
        return;
    }
    dotflex_lib::run()
}
