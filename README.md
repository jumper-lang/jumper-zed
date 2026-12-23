# Jumper for Zed

The [Jumper](https://github.com/jumper-lang/jumper) language in Zed. Scripts (`.jmp`), configs (`.jmc`)
and access policies (`.jma`) share the [Tree-sitter grammar](https://github.com/jumper-lang/tree-sitter-jumper).

Syntax highlighting, bracket matching and indentation work without Java. The Rust adapter starts
Jumper's Java language server (`jmp --lsp`) for diagnostics, completion, hover and go-to-definition.

## Install

Clone this repository and install Rust through rustup. For the language server, install Java 21+
and make sure `java` is on your PATH.

```sh
git clone https://github.com/jumper-lang/jumper-zed.git
rustup target add wasm32-wasip2
```

In Zed, open **Extensions**, click **Install Dev Extension** and select the cloned directory.
Zed downloads the WASI SDK on the first build. Open [tests/sample.jmp](tests/sample.jmp) after the build finishes.

File icons are available separately in [Jumper Icons](https://github.com/jumper-lang/jumper-zed-icons).
If you used the combined 0.1.0 extension, select a new icon theme after upgrading.

## Settings

On first use the adapter downloads [jmp.jar 0.11.0](https://github.com/jumper-lang/jumper/releases/tag/v0.11.0)
and checks its SHA-256 against the value pinned in [src/lib.rs](src/lib.rs). By default it runs
`java` from `PATH`. To use a local build of Jumper, set the absolute path to the JAR in Zed's settings.

```json
{
  "lsp": {
    "jumper": {
      "settings": {
        "jar": "/path/to/jumper/lang/build/libs/jmp.jar"
      }
    }
  }
}
```

- `lsp.jumper.binary.path` selects the Java executable.
- `lsp.jumper.binary.arguments` passes extra JVM arguments, such as `["-Xmx512m"]`.
- `lsp.jumper.settings.jar` selects a local JAR and skips the download.

The adapter appends `-cp <jar> me.padej.jumper.Main --lsp` to the JVM arguments.

## Development

[extension.toml](extension.toml) pins the parser revision. Zed compiles the generated C sources
from that revision. The language configuration and editor queries live in [languages/jumper/](languages/jumper/).

To run the tests, install Tree-sitter CLI 0.26 and a C compiler. The test script clones the pinned
grammar into `grammars/jumper` if needed. Pass additional file paths to parse them alongside the fixture.

```sh
cargo build --locked --release --target wasm32-wasip2
node scripts/test.mjs
```

See [Zed language extensions](https://zed.dev/docs/extensions/languages) for details.
