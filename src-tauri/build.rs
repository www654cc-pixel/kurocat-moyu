fn main() {
    println!("cargo:rerun-if-env-changed=MOYUBOX_YY_THUNKS_OBJ");
    println!("cargo:rerun-if-env-changed=MOYUBOX_VC_LTL_LIB");
    println!("cargo:rerun-if-env-changed=MOYUBOX_WIN7_OLE32_SHIM_OBJ");
    #[cfg(feature = "win7")]
    {
        if let Ok(vc_ltl) = std::env::var("MOYUBOX_VC_LTL_LIB") {
            let trimmed = vc_ltl.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-search=native={}", trimmed);
            }
        }
        if let Ok(shim) = std::env::var("MOYUBOX_WIN7_OLE32_SHIM_OBJ") {
            for part in shim.split(';') {
                let trimmed = part.trim();
                if !trimmed.is_empty() {
                    println!("cargo:rustc-link-arg-bin=MoyuBox={}", trimmed);
                }
            }
        }
        if let Ok(obj) = std::env::var("MOYUBOX_YY_THUNKS_OBJ") {
            let trimmed = obj.trim();
            if !trimmed.is_empty() {
                println!("cargo:rustc-link-arg-bin=MoyuBox={}", trimmed);
                println!("cargo:rustc-link-arg-bin=MoyuBox=/SUBSYSTEM:WINDOWS,6.01");
            }
        }
    }
    if std::env::var("CARGO_CFG_TARGET_OS").as_deref() == Ok("macos") {
        println!("cargo:rerun-if-changed=native/trackpad.c");
        println!("cargo:rerun-if-changed=native/modifier_mapping.c");
        cc::Build::new()
            .file("native/modifier_mapping.c")
            .file("native/trackpad.c")
            .compile("moyubox_trackpad");
        println!("cargo:rustc-link-lib=framework=CoreFoundation");
    }
    tauri_build::build()
}
