use std::env;
use std::fs;
use std::io::{self, BufRead, Read, Write};
use std::path::Path;
use std::sync::Arc;

use crate::chunker::ChunkerService;
use crate::config::{AppConfig, default_app_data_dir};
use crate::deeplink;
use crate::importer::{
    ImportReport, SentenceImportItem, WordImportItem, import_sentences, import_words,
    parse_sentence_source, parse_word_source,
};
use crate::mcp;
use crate::models::DownloadManager;
use crate::state::AppState;
use crate::storage::Storage;
use crate::tts::TtsService;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum ImportKind {
    Word,
    Phrase,
    Sentence,
}

impl ImportKind {
    fn parse(value: &str) -> Option<Self> {
        match value.to_ascii_lowercase().as_str() {
            "word" | "words" | "vocab" | "vocabulary" => Some(Self::Word),
            "phrase" | "phrases" => Some(Self::Phrase),
            "sentence" | "sentences" => Some(Self::Sentence),
            _ => None,
        }
    }

    fn is_sentence(self) -> bool {
        matches!(self, Self::Sentence)
    }

    fn default_word_kind(self) -> &'static str {
        match self {
            Self::Phrase => "phrase",
            _ => "word",
        }
    }
}

struct ImportArgs {
    collection: Option<String>,
    format: Option<String>,
    file: Option<String>,
    meaning: Option<String>,
    phonetic: Option<String>,
    translation: Option<String>,
    voice: Option<String>,
    speed: Option<f64>,
    kind: Option<String>,
    chunks: Option<Vec<String>>,
    chunk_translations: Option<Vec<Option<String>>>,
    no_chunk: bool,
    json_output: bool,
    positionals: Vec<String>,
    singular: bool,
}

impl Default for ImportArgs {
    fn default() -> Self {
        Self {
            collection: None,
            format: None,
            file: None,
            meaning: None,
            phonetic: None,
            translation: None,
            voice: None,
            speed: None,
            kind: None,
            chunks: None,
            chunk_translations: None,
            no_chunk: false,
            json_output: false,
            positionals: Vec::new(),
            singular: false,
        }
    }
}

fn root_help() -> String {
    let executable = env::args().next().unwrap_or_else(|| "dianwo".to_string());
    format!(
        "Dianwo 英语 CLI\n\n\
用法:\n  {executable} import words <文件|-> [选项]\n  {executable} import phrases <文件|-> [选项]\n  {executable} import sentences <文件|-> [选项]\n  {executable} import word <单词> [选项]\n  {executable} import phrase <短语> [选项]\n  {executable} import sentence <句子> [选项]\n  {executable} mcp\n  {executable} mcp-config\n  {executable} open [路径|dianwo://链接]\n  {executable} help\n\n\
导入示例:\n  {executable} import words words.json --collection 我的词库\n  {executable} import phrases phrases.tsv --format tsv\n  {executable} import sentences sentences.csv --format csv --collection 口语\n  {executable} import word apple --meaning 苹果 --phonetic /ˈæpəl/\n  {executable} import sentence \"I like apples.\" --translation \"我喜欢苹果。\"\n\n\
MCP:\n  {executable} mcp          通过 stdio 启动 MCP 服务\n  {executable} mcp-config   输出可直接使用的 MCP 客户端配置\n\n\
数据位置:\n  默认使用桌面应用数据目录，可通过 DIANWO_DATA_DIR、DIANWO_DATABASE、\n  DIANWO_MODEL_DIR、DIANWO_APP_DATA_DIR 环境变量覆盖。\n\n\
运行 {executable} import --help 查看导入选项。"
    )
}

fn import_help(executable: &str) -> String {
    format!(
        "导入单词、短语或句子\n\n\
用法:\n  {executable} import <words|phrases|sentences|word|phrase|sentence> [内容] [选项]\n\n\
选项:\n  -c, --collection <名称>   导入到指定集合，不存在时自动创建\n  --format <格式>          文件格式：json、ndjson、csv、tsv、text、auto\n  --file <路径>            从文件读取（- 表示标准输入）\n  --kind <word|phrase>     words 导入时的默认类型\n  --meaning <释义>         单词/短语释义\n  --phonetic <音标>        单词音标\n  --translation <翻译>     句子或单词的翻译/释义\n  --voice <音色>           句子音色\n  --speed <速度>           句子速度（0.5 - 2.0）\n  --chunks <列表>          手动分块，JSON 数组或用 | 分隔\n  --chunk-translations <列表> 分块翻译，JSON 数组或用 | 分隔\n  --no-chunk               不调用分词模型，整句作为单个分块导入\n  --json                   以 JSON 输出导入结果\n  -h, --help               显示帮助\n\n\
文件格式:\n  JSON: 字符串数组或对象数组，例如 [{{\"word\":\"apple\",\"meaning\":\"苹果\"}}]\n  NDJSON: 每行一个 JSON 条目\n  CSV/TSV: 可带表头（word, meaning, phonetic, kind, collection 等）\n  文本: 每行一个条目；可用 Tab 分隔含义或翻译\n\n\
示例:\n  {executable} import words words.txt --collection 阅读\n  {executable} import phrases phrases.json\n  {executable} import sentences sentences.tsv --collection 听力\n  {executable} import word apple --meaning 苹果 --phonetic /ˈæpəl/"
    )
}

fn read_stdin() -> Result<String, String> {
    let mut buffer = String::new();
    io::stdin()
        .read_to_string(&mut buffer)
        .map_err(|error| format!("读取标准输入失败：{error}"))?;
    Ok(buffer)
}

fn read_source(source: Option<&str>) -> Result<(String, Option<String>), String> {
    match source {
        None | Some("-") => Ok((read_stdin()?, None)),
        Some(path) => {
            let content = fs::read_to_string(path)
                .map_err(|error| format!("读取文件 {path} 失败：{error}"))?;
            let extension = Path::new(path)
                .extension()
                .and_then(|value| value.to_str())
                .map(|value| value.to_ascii_lowercase());
            Ok((content, extension))
        }
    }
}

fn format_from_extension(extension: &str) -> Option<&'static str> {
    match extension {
        "json" => Some("json"),
        "jsonl" | "ndjson" => Some("ndjson"),
        "csv" => Some("csv"),
        "tsv" | "tab" => Some("tsv"),
        "txt" | "text" | "md" => Some("text"),
        _ => None,
    }
}

fn parse_string_list(value: &str, label: &str) -> Result<Vec<String>, String> {
    let trimmed = value.trim();
    if trimmed.starts_with('[') {
        return serde_json::from_str::<Vec<String>>(trimmed)
            .map_err(|error| format!("{label} 不是有效的字符串数组：{error}"));
    }
    Ok(trimmed
        .split('|')
        .map(|part| part.trim().to_string())
        .filter(|part| !part.is_empty())
        .collect())
}

fn parse_chunk_translations(value: &str) -> Result<Vec<Option<String>>, String> {
    let trimmed = value.trim();
    if trimmed.starts_with('[') {
        return serde_json::from_str::<Vec<Option<String>>>(trimmed)
            .map_err(|error| format!("chunk-translations 不是有效的数组：{error}"));
    }
    Ok(trimmed
        .split('|')
        .map(|part| {
            let part = part.trim();
            if part.is_empty() {
                None
            } else {
                Some(part.to_string())
            }
        })
        .collect())
}

fn next_value(args: &[String], index: &mut usize, flag: &str) -> Result<String, String> {
    *index += 1;
    args.get(*index)
        .cloned()
        .ok_or_else(|| format!("参数 {flag} 需要一个值。"))
}

fn parse_import_args(
    args: &[String],
    kind: ImportKind,
    singular: bool,
) -> Result<ImportArgs, String> {
    let mut parsed = ImportArgs {
        singular,
        ..Default::default()
    };
    let mut index = 0;
    while index < args.len() {
        let argument = args[index].as_str();
        match argument {
            "--collection" | "-c" => {
                parsed.collection = Some(next_value(args, &mut index, argument)?);
            }
            "--format" => {
                parsed.format = Some(next_value(args, &mut index, argument)?);
            }
            "--file" => {
                parsed.file = Some(next_value(args, &mut index, argument)?);
            }
            "--meaning" => {
                parsed.meaning = Some(next_value(args, &mut index, argument)?);
            }
            "--phonetic" | "--ipa" => {
                parsed.phonetic = Some(next_value(args, &mut index, argument)?);
            }
            "--translation" => {
                parsed.translation = Some(next_value(args, &mut index, argument)?);
            }
            "--voice" => {
                parsed.voice = Some(next_value(args, &mut index, argument)?);
            }
            "--speed" => {
                let value = next_value(args, &mut index, argument)?;
                let speed = value
                    .parse::<f64>()
                    .map_err(|_| format!("--speed 不是有效的数字：{value}"))?;
                parsed.speed = Some(speed);
            }
            "--kind" => {
                let value = next_value(args, &mut index, argument)?;
                let normalized = value.to_ascii_lowercase();
                if !matches!(normalized.as_str(), "word" | "phrase") {
                    return Err("--kind 只能是 word 或 phrase。".to_string());
                }
                parsed.kind = Some(normalized);
            }
            "--chunks" => {
                let value = next_value(args, &mut index, argument)?;
                parsed.chunks = Some(parse_string_list(&value, "--chunks")?);
            }
            "--chunk-translations" => {
                let value = next_value(args, &mut index, argument)?;
                parsed.chunk_translations = Some(parse_chunk_translations(&value)?);
            }
            "--no-chunk" => {
                parsed.no_chunk = true;
            }
            "--json" => {
                parsed.json_output = true;
            }
            "--help" | "-h" => {
                return Err("__HELP__".to_string());
            }
            "--" => {
                parsed.positionals.extend(args[index + 1..].iter().cloned());
                break;
            }
            other if other.starts_with('-') && other != "-" => {
                return Err(format!("未知参数：{other}"));
            }
            other => {
                parsed.positionals.push(other.to_string());
            }
        }
        index += 1;
    }
    let _ = kind;
    Ok(parsed)
}

fn word_item_from_args(text: String, args: &ImportArgs) -> WordImportItem {
    WordImportItem {
        word: text,
        phonetic: args.phonetic.clone(),
        meaning: args.meaning.clone().or_else(|| args.translation.clone()),
        kind: args.kind.clone(),
        collection: args.collection.clone(),
        ..Default::default()
    }
}

fn sentence_item_from_args(text: String, args: &ImportArgs) -> SentenceImportItem {
    SentenceImportItem {
        text,
        translation: args.translation.clone().or_else(|| args.meaning.clone()),
        voice: args.voice.clone(),
        speed: args.speed,
        chunks: args.chunks.clone(),
        chunk_translations: args.chunk_translations.clone(),
        collection: args.collection.clone(),
    }
}

fn print_report(report: &ImportReport, json_output: bool) -> Result<(), String> {
    if json_output {
        let output = serde_json::to_string_pretty(report)
            .map_err(|error| format!("序列化导入结果失败：{error}"))?;
        println!("{output}");
        return Ok(());
    }
    if let Some(collection) = report.collection.as_deref() {
        println!("目标集合：{collection}");
    }
    println!(
        "导入 {}：共 {} 条，新增 {}，更新 {}，跳过 {}，失败 {}",
        report.kind, report.total, report.created, report.updated, report.skipped, report.failed
    );
    for item in &report.items {
        if item.status == "failed" {
            let text = item.text.as_deref().unwrap_or("");
            let message = item.message.as_deref().unwrap_or("");
            eprintln!("  #{} 失败：{} {}", item.index + 1, text, message);
        }
    }
    Ok(())
}

fn create_runtime() -> Result<tokio::runtime::Runtime, String> {
    tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
        .map_err(|error| format!("初始化运行时失败：{error}"))
}

pub(crate) fn build_cli_state() -> Result<AppState, String> {
    let app_data = default_app_data_dir();
    let config = Arc::new(AppConfig::from_env(
        app_data.join("data"),
        app_data.join("models"),
    ));
    let storage = Arc::new(Storage::new(config.database_path.clone()));
    storage
        .initialize()
        .map_err(|error| format!("初始化本地数据库失败：{error}"))?;
    let chunker = ChunkerService::new(config.clone());
    let tts = TtsService::new(config.clone());
    let downloads = DownloadManager::new(config.clone(), chunker.clone(), tts.clone());
    Ok(AppState {
        config,
        storage,
        downloads,
        chunker,
        tts,
    })
}

async fn run_import_async(
    state: &AppState,
    kind: ImportKind,
    args: ImportArgs,
) -> Result<ImportReport, String> {
    let file_source = if let Some(file) = args.file.clone() {
        Some(file)
    } else if !args.singular
        && args.positionals.len() == 1
        && (args.positionals[0] == "-" || Path::new(&args.positionals[0]).is_file())
    {
        Some(args.positionals[0].clone())
    } else {
        None
    };

    if let Some(source) = file_source {
        let (raw, extension) = read_source(Some(&source))?;
        let format = args.format.clone().or_else(|| {
            extension
                .as_deref()
                .and_then(format_from_extension)
                .map(str::to_string)
        });
        if kind.is_sentence() {
            let items = parse_sentence_source(&raw, format.as_deref())?;
            return import_sentences(state, items, args.collection.clone(), args.no_chunk).await;
        }
        let items = parse_word_source(&raw, format.as_deref())?;
        return import_words(
            state,
            items,
            args.kind.as_deref().unwrap_or(kind.default_word_kind()),
            args.collection.clone(),
        )
        .await;
    }

    if !args.singular && args.positionals.is_empty() {
        let (raw, _) = read_source(None)?;
        if kind.is_sentence() {
            let items = parse_sentence_source(&raw, args.format.as_deref())?;
            return import_sentences(state, items, args.collection.clone(), args.no_chunk).await;
        }
        let items = parse_word_source(&raw, args.format.as_deref())?;
        return import_words(
            state,
            items,
            args.kind.as_deref().unwrap_or(kind.default_word_kind()),
            args.collection.clone(),
        )
        .await;
    }

    if !args.singular && args.positionals.len() > 1 {
        if kind.is_sentence() {
            let items: Vec<SentenceImportItem> = args
                .positionals
                .iter()
                .cloned()
                .map(|text| {
                    let mut item = sentence_item_from_args(text, &args);
                    if item.collection.is_none() {
                        item.collection = args.collection.clone();
                    }
                    item
                })
                .collect();
            return import_sentences(state, items, None, args.no_chunk).await;
        }
        let items: Vec<WordImportItem> = args
            .positionals
            .iter()
            .cloned()
            .map(|text| word_item_from_args(text, &args))
            .collect();
        return import_words(
            state,
            items,
            args.kind.as_deref().unwrap_or(kind.default_word_kind()),
            args.collection.clone(),
        )
        .await;
    }

    let text = if args.positionals.is_empty() {
        read_stdin()?.trim().to_string()
    } else {
        args.positionals.join(" ")
    };
    if text.is_empty() {
        return Err("导入内容不能为空。".to_string());
    }
    if kind.is_sentence() {
        let items = vec![sentence_item_from_args(text, &args)];
        return import_sentences(state, items, args.collection.clone(), args.no_chunk).await;
    }
    let items = vec![word_item_from_args(text, &args)];
    import_words(
        state,
        items,
        args.kind.as_deref().unwrap_or(kind.default_word_kind()),
        args.collection.clone(),
    )
    .await
}

fn run_import(kind_arg: &str, args: &[String]) -> i32 {
    let Some(kind) = ImportKind::parse(kind_arg) else {
        eprintln!("未知的导入类型：{kind_arg}（可选 words、phrases、sentences）。");
        return 2;
    };
    let singular = matches!(
        kind_arg.to_ascii_lowercase().as_str(),
        "word" | "phrase" | "sentence"
    );
    let parsed = match parse_import_args(args, kind, singular) {
        Ok(parsed) => parsed,
        Err(message) if message == "__HELP__" => {
            let executable = env::args().next().unwrap_or_else(|| "dianwo".to_string());
            println!("{}", import_help(&executable));
            return 0;
        }
        Err(message) => {
            eprintln!("{message}");
            return 2;
        }
    };
    let state = match build_cli_state() {
        Ok(state) => state,
        Err(message) => {
            eprintln!("{message}");
            return 1;
        }
    };
    let json_output = parsed.json_output;
    let runtime = match create_runtime() {
        Ok(runtime) => runtime,
        Err(message) => {
            eprintln!("{message}");
            return 1;
        }
    };
    let report = match runtime.block_on(run_import_async(&state, kind, parsed)) {
        Ok(report) => report,
        Err(message) => {
            eprintln!("导入失败：{message}");
            return 1;
        }
    };
    if let Err(message) = print_report(&report, json_output) {
        eprintln!("{message}");
        return 1;
    }
    if report.failed > 0 { 1 } else { 0 }
}

fn mcp_help(executable: &str) -> String {
    format!(
        "启动 Dianwo MCP 服务（stdio）\n\n\
用法:\n  {executable} mcp\n\n\
服务会通过标准输入/输出使用 MCP JSON-RPC 协议，共享桌面应用的本地数据库。\n\
可用工具：import_words、import_phrases、import_sentences、list_words、get_word、\n\
list_sentences、get_sentence、list_collections、open_dianwo。\n\
可用资源：dianwo://words、dianwo://sentences、dianwo://collections。\n\n\
在 MCP 客户端中配置：\n  command: {executable}\n  args: [\"mcp\"]\n\n\
可运行 {executable} mcp-config 生成完整 JSON 配置。"
    )
}

fn mcp_config(executable: &std::path::Path) -> Result<String, String> {
    let command = executable.to_string_lossy().to_string();
    let config = serde_json::json!({
        "mcpServers": {
            "dianwo": {
                "command": command,
                "args": ["mcp"]
            }
        }
    });
    serde_json::to_string_pretty(&config).map_err(|error| error.to_string())
}

fn run_mcp(args: &[String]) -> i32 {
    if args
        .iter()
        .any(|arg| matches!(arg.as_str(), "--help" | "-h"))
    {
        let executable = env::args().next().unwrap_or_else(|| "dianwo".to_string());
        println!("{}", mcp_help(&executable));
        return 0;
    }
    if args
        .iter()
        .any(|arg| arg == "--print-config" || arg == "--config")
    {
        let executable = env::current_exe().unwrap_or_else(|_| "dianwo".into());
        match mcp_config(&executable) {
            Ok(output) => {
                println!("{output}");
                return 0;
            }
            Err(message) => {
                eprintln!("{message}");
                return 1;
            }
        }
    }
    if let Some(unknown) = args.first() {
        eprintln!("未知参数：{unknown}");
        return 2;
    }
    let state = match build_cli_state() {
        Ok(state) => state,
        Err(message) => {
            eprintln!("{message}");
            return 1;
        }
    };
    let runtime = match create_runtime() {
        Ok(runtime) => runtime,
        Err(message) => {
            eprintln!("{message}");
            return 1;
        }
    };
    let mut server = mcp::McpServer::new(state);
    let mut stdin = io::stdin().lock();
    let mut stdout = io::stdout().lock();
    let mut line = String::new();
    loop {
        line.clear();
        match stdin.read_line(&mut line) {
            Ok(0) => break,
            Ok(_) => {}
            Err(error) => {
                eprintln!("读取 MCP 请求失败：{error}");
                return 1;
            }
        }
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        let response = runtime.block_on(server.handle_line(trimmed));
        if let Some(response) = response {
            let text = serde_json::to_string(&response).unwrap_or_else(|error| {
                serde_json::json!({
                    "jsonrpc": "2.0",
                    "id": null,
                    "error": { "code": -32603, "message": format!("序列化响应失败：{error}") }
                })
                .to_string()
            });
            if let Err(error) = writeln!(stdout, "{text}") {
                eprintln!("写入 MCP 响应失败：{error}");
                return 1;
            }
            if let Err(error) = stdout.flush() {
                eprintln!("刷新 MCP 响应失败：{error}");
                return 1;
            }
        }
    }
    0
}

fn run_open(args: &[String]) -> i32 {
    if let Some(argument) = args.first() {
        if matches!(argument.as_str(), "--help" | "-h") {
            println!("用法: dianwo open [路径|dianwo://链接]\n示例: dianwo open /review");
            return 0;
        }
    }
    let target = args.first().map(String::as_str).unwrap_or("/");
    match deeplink::open_target(target) {
        Ok(url) => {
            println!("已打开：{url}");
            0
        }
        Err(message) => {
            eprintln!("{message}");
            1
        }
    }
}

pub fn try_run() -> Option<i32> {
    let args: Vec<String> = env::args().skip(1).collect();
    let first = args.first()?.as_str();
    match first {
        "help" | "--help" | "-h" => {
            println!("{}", root_help());
            Some(0)
        }
        "--version" | "-V" | "version" => {
            println!("dianwo {}", env!("CARGO_PKG_VERSION"));
            Some(0)
        }
        "mcp" | "serve-mcp" => Some(run_mcp(&args[1..])),
        "open" => Some(run_open(&args[1..])),
        "mcp-config" => {
            let executable = env::current_exe().unwrap_or_else(|_| "dianwo".into());
            match mcp_config(&executable) {
                Ok(output) => {
                    println!("{output}");
                    Some(0)
                }
                Err(message) => {
                    eprintln!("{message}");
                    Some(1)
                }
            }
        }
        "import" => {
            let Some(kind_arg) = args.get(1).map(String::as_str) else {
                eprintln!("缺少导入类型，例如：dianwo import words words.json");
                return Some(2);
            };
            if matches!(kind_arg, "--help" | "-h") {
                let executable = env::args().next().unwrap_or_else(|| "dianwo".to_string());
                println!("{}", import_help(&executable));
                return Some(0);
            }
            Some(run_import(kind_arg, &args[2..]))
        }
        value
            if value.starts_with("import-")
                && ImportKind::parse(value.trim_start_matches("import-")).is_some() =>
        {
            Some(run_import(value.trim_start_matches("import-"), &args[1..]))
        }
        value if ImportKind::parse(value).is_some() => {
            let kind = value.to_string();
            Some(run_import(&kind, &args[1..]))
        }
        _ => None,
    }
}
