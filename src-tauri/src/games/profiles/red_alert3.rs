use crate::games::{GameId, GamePolicy, GameSpec};
pub const PROFILE: &str = "red_alert3";
pub const SPEC: GameSpec = GameSpec { id: GameId::RedAlert3, profile: PROFILE, policy: GamePolicy::GENERIC };

use std::path::{Path, PathBuf};

pub const ROUTE: &str = "Command & Conquer: Generals route (Red Alert 3)";

// Keep the configured launcher as the user's selection. Only its corresponding
// game image owns the Network sockets in the two captured installations.
pub fn files(launcher: &Path) -> Result<(PathBuf, PathBuf, bool), String> {
    let root = launcher.parent().ok_or("Select the full path to RA3Coop.exe or RA3.exe.")?;
    let name = launcher.file_name().unwrap_or_default().to_string_lossy();
    let (binary, config, coop) = match name.to_ascii_lowercase().as_str() {
        "ra3coop.exe" => ("ra3_1.9.game", "RA3_english_1.9.SkuDef", true),
        "ra3.exe" => ("RA3_1.12.game", "RA3_English_1.12.SkuDef", false),
        _ => return Err("Select RA3Coop.exe (1.9) or RA3.exe (1.12).".into()),
    };
    Ok((root.join("Data").join(binary), root.join(config), coop))
}

pub fn arguments(config: &Path, coop: bool, extra: Vec<String>) -> Result<Vec<String>, String> {
    let mut args = vec!["-config".to_string(), config.to_str().ok_or("Invalid RA3 config path")?.to_owned()];
    let mut custom_config = false;
    let mut it = extra.into_iter();
    while let Some(arg) = it.next() {
        if arg.eq_ignore_ascii_case("-config") {
            if custom_config { return Err("RA3: specify only one -config file.".into()); }
            let supplied = it.next().ok_or("RA3: missing -config file.")?;
            let supplied = Path::new(&supplied);
            let resolved = config.parent().unwrap_or(Path::new("")).join(supplied);
            if !resolved.is_file() || resolved.parent().and_then(|p|p.canonicalize().ok()) != config.parent().and_then(|p|p.canonicalize().ok())
                || !resolved.extension().is_some_and(|ext|ext.eq_ignore_ascii_case("skudef")) {
                return Err("RA3: choose a .SkuDef in the selected RA3 folder.".into());
            }
            args[1] = resolved.to_string_lossy().into_owned();
            custom_config = true;
        } else {
            args.push(arg);
        }
    }
    if coop {
        if !args.iter().any(|a|a.eq_ignore_ascii_case("-coop")) { args.push("-coop".into()); }
        if !args.iter().any(|a|matches!(a.to_ascii_lowercase().as_str(),"-low"|"-medium"|"-high"|"-ultrahigh"|"-verylow"|"-veryhigh")) {
            args.push("-medium".into());
        }
    }
    Ok(args)
}

// Check the selected top-level SkuDef. Earlier versions in add-config
// lines are data dependencies and do not select the running game.
pub fn validate_config(config:&Path,image:&Path)->Result<(),String> {
    let bytes=std::fs::read(config).map_err(|e|format!("RA3 cannot read SkuDef: {e}"))?;
    let text=String::from_utf8_lossy(&bytes);
    let target=image.file_name().and_then(|n|n.to_str()).ok_or("Invalid RA3 game name.")?;
    for line in text.trim_start_matches('\u{feff}').lines() {
        let Some((key,value))=line.trim().split_once(char::is_whitespace) else { continue };
        if !key.eq_ignore_ascii_case("set-exe") {continue}
        let declared=value.trim().trim_matches('"').replace('\\',"/");
        if !declared.rsplit('/').next().is_some_and(|s|s.eq_ignore_ascii_case(target)) {
            return Err(format!("RA3 SkuDef selects {declared}. This launcher requires {target}."));
        }
        break;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn captured_launchers() {
        let root = Path::new("C&C - Red Alert 3").join("RA3");
        let (image,config,coop) = files(&root.join("RA3Coop.exe")).unwrap();
        assert_eq!(image,root.join("Data").join("ra3_1.9.game"));
        assert_eq!(config,root.join("RA3_english_1.9.SkuDef"));
        let args = arguments(&config,coop,vec![]).unwrap();
        assert_eq!(&args[2..],["-coop","-medium"]);
        let args = arguments(&config,coop,vec!["-coop".into(),"-high".into()]).unwrap();
        assert_eq!(&args[2..],["-coop","-high"]);
        let (image,config,coop) = files(&root.join("RA3.exe")).unwrap();
        assert_eq!(image,root.join("Data").join("RA3_1.12.game"));
        assert_eq!(arguments(&config,coop,vec![]).unwrap().len(),2);
        assert!(files(&root.join("other.exe")).is_err());
    }
}
