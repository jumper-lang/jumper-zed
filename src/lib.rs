use sha2::{Digest, Sha256};
use std::{env, fs};
use zed_extension_api::{self as zed, settings::LspSettings};

const VERSION: &str = "0.11.0";
const SHA256: &str = "fec89991055699f69c39112e4024e7f088dd023c8f8b8560511090b1d9a31c4d";

fn server_jar() -> zed::Result<String> {
    let file = format!("jmp-{VERSION}.jar");
    let valid =
        || fs::read(&file).is_ok_and(|bytes| format!("{:x}", Sha256::digest(bytes)) == SHA256);
    if !valid() {
        let url =
            format!("https://github.com/jumper-lang/jumper/releases/download/v{VERSION}/jmp.jar");
        zed::download_file(&url, &file, zed::DownloadedFileType::Uncompressed)?;
        if !valid() {
            return Err(format!(
                "Jumper {VERSION}: jmp.jar failed SHA-256 verification"
            ));
        }
    }
    Ok(env::current_dir()
        .map_err(|e| e.to_string())?
        .join(file)
        .to_string_lossy()
        .into_owned())
}

struct Jumper;

impl zed::Extension for Jumper {
    fn new() -> Self {
        Self
    }

    fn language_server_command(
        &mut self,
        id: &zed::LanguageServerId,
        worktree: &zed::Worktree,
    ) -> zed::Result<zed::Command> {
        let settings = LspSettings::for_worktree(id.as_ref(), worktree)?;
        let mut command = None;
        let mut args = Vec::new();
        let mut env = Vec::new();
        if let Some(binary) = settings.binary {
            command = binary.path;
            args = binary.arguments.unwrap_or_default();
            env = binary.env.unwrap_or_default().into_iter().collect();
        }
        let command = command
            .or_else(|| worktree.which("java"))
            .ok_or("Jumper requires Java 21+ on PATH or lsp.jumper.binary.path")?;
        let jar = match settings
            .settings
            .as_ref()
            .and_then(|s| s["jar"].as_str())
            .filter(|p| !p.is_empty())
        {
            Some(path) => path.to_owned(),
            None => server_jar()?,
        };
        args.extend([
            "-cp".into(),
            jar,
            "me.padej.jumper.Main".into(),
            "--lsp".into(),
        ]);
        Ok(zed::Command { command, args, env })
    }
}

zed::register_extension!(Jumper);
