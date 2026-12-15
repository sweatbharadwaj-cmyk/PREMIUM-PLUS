import { useMemo, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  FileCode2,
  Layers,
  Loader2,
  Package,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { DEFAULT_PROJECT_CONFIG } from '../data/presets';
import {
  downloadAndroidProjectZip,
  generateAndroidProject,
  sanitizeModuleName,
  sanitizePackageName,
} from '../generator/androidProjectGenerator';
import type { ProjectConfig } from '../types';

export function NativeAndroidExportPanel() {
  const [config, setConfig] = useState<ProjectConfig>(DEFAULT_PROJECT_CONFIG);
  const [selectedFileIndex, setSelectedFileIndex] = useState(0);
  const [downloading, setDownloading] = useState(false);
  const [copiedPath, setCopiedPath] = useState<string | null>(null);

  const generatedFiles = useMemo(() => generateAndroidProject(config), [config]);
  const activeFile = generatedFiles[selectedFileIndex] ?? generatedFiles[0];

  const safePkg = sanitizePackageName(config.packageName);
  const safeMod = sanitizeModuleName(config.moduleName);

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadAndroidProjectZip(config);
    } finally {
      setDownloading(false);
    }
  };

  const handleCopyCode = async () => {
    if (!activeFile) return;
    try {
      await navigator.clipboard.writeText(activeFile.content);
      setCopiedPath(activeFile.path);
      window.setTimeout(() => setCopiedPath(null), 1600);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <section className="space-y-4">
      {/* Architecture Confirmation Banner */}
      <div className="bg-white/85 backdrop-blur-md border border-white/90 shadow-sm rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
              <Smartphone className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>100% Pure Native Android Kotlin + Jetpack Compose + ExoPlayer</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">
              Zero WebView and zero HTML/JS wrappers. Built directly with{' '}
              <strong>AndroidX Media3 ExoPlayer</strong>, <strong>OkHttp InnerTube API</strong>,{' '}
              <strong>Jetpack Compose LazyColumn</strong>, and <strong>Coil Disk+Memory Cache</strong>{' '}
              so it compiles cleanly inside your existing Android app.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="min-h-[42px] px-4 rounded-full crystal-orb-active text-amber-950 text-xs font-extrabold inline-flex items-center gap-2 shrink-0 disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>
              {downloading
                ? 'Packaging ZIP...'
                : config.targetType === 'library'
                  ? `Download :${safeMod} Module ZIP`
                  : 'Download Native App ZIP'}
            </span>
          </button>
        </div>

        {/* Clean Unboxed Technical Specs */}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold text-emerald-800 pt-2 border-t border-slate-200/80">
          <span className="inline-flex items-center gap-1">
            <ShieldCheck className="w-3.5 h-3.5" />
            Zero WebView
          </span>
          <span aria-hidden="true">·</span>
          <span>Media3 ExoPlayer 1.5</span>
          <span aria-hidden="true">·</span>
          <span>Kotlin 2.0 + Compose</span>
          <span aria-hidden="true">·</span>
          <span>Zero-Blank Fast-Scroll LazyColumn</span>
        </div>
      </div>

      {/* Compilation Target Switcher (Library Module for Host App vs Standalone App) */}
      <div className="bg-white/85 backdrop-blur-md border border-white/90 shadow-sm rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="space-y-2">
          <div className="text-xs font-bold text-[#0F172A]">Compilation Mode</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setConfig((prev) => ({ ...prev, targetType: 'library' }));
                setSelectedFileIndex(0);
              }}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl text-left transition-all flex items-start gap-2.5 border ${
                config.targetType === 'library'
                  ? 'bg-sky-50 border-sky-400 text-slate-900 shadow-sm'
                  : 'bg-white/70 border-slate-200/90 text-[#0F172A] hover:bg-white'
              }`}
            >
              <Layers className="w-4 h-4 mt-0.5 shrink-0 text-sky-700" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold">Android Library Module (Recommended)</div>
                <div className="text-[11px] text-slate-600 leading-snug">
                  Compiles directly inside your existing Android app as <code>:{safeMod}</code>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setConfig((prev) => ({ ...prev, targetType: 'application' }));
                setSelectedFileIndex(0);
              }}
              className={`min-h-[48px] px-3.5 py-2.5 rounded-2xl text-left transition-all flex items-start gap-2.5 border ${
                config.targetType === 'application'
                  ? 'bg-sky-50 border-sky-400 text-slate-900 shadow-sm'
                  : 'bg-white/70 border-slate-200/90 text-[#0F172A] hover:bg-white'
              }`}
            >
              <Package className="w-4 h-4 mt-0.5 shrink-0 text-sky-700" />
              <div className="min-w-0">
                <div className="text-xs font-extrabold">Standalone Native Android App</div>
                <div className="text-[11px] text-slate-600 leading-snug">
                  Complete installable APK / AAB Gradle project
                </div>
              </div>
            </button>
          </div>
        </div>

        {/* Package & Module Settings */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-700">App / Feature Name</span>
            <input
              type="text"
              value={config.appName}
              onChange={(e) => setConfig((p) => ({ ...p, appName: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl bg-white/45 border border-white/75 text-xs font-medium text-[#0F172A] focus:outline-none focus:bg-white/75"
            />
          </label>
          <label className="space-y-1">
            <span className="text-[11px] font-bold text-slate-700">Kotlin Package Name</span>
            <input
              type="text"
              value={config.packageName}
              onChange={(e) => setConfig((p) => ({ ...p, packageName: e.target.value }))}
              className="w-full h-10 px-3 rounded-xl bg-white/45 border border-white/75 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white/75"
            />
          </label>
          {config.targetType === 'library' && (
            <label className="space-y-1">
              <span className="text-[11px] font-bold text-slate-700">Gradle Module Name</span>
              <input
                type="text"
                value={config.moduleName}
                onChange={(e) => setConfig((p) => ({ ...p, moduleName: e.target.value }))}
                className="w-full h-10 px-3 rounded-xl bg-white/45 border border-white/75 text-xs font-mono text-[#0F172A] focus:outline-none focus:bg-white/75"
              />
            </label>
          )}
        </div>

        {/* Unified Open-Source Native Stack Feature Toggles */}
        <div className="space-y-2 pt-1">
          <div className="text-xs font-bold text-[#0F172A]">
            Integrated Open-Source Native Engines (Unified Media3 ExoPlayer)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {(
              [
                ['enableNewPipeExtractor', 'NewPipeExtractor', 'Direct YT streams'],
                ['enableSponsorBlock', 'SponsorBlock', 'Auto-skip sponsors'],
                ['enableReturnYouTubeDislike', 'Return YT Dislike', 'PipePipe / RVX votes'],
                ['enableDeArrow', 'DeArrow Titles', 'LibreTube clean titles'],
                ['enableSyncedLyrics', 'OuterTune Lyrics', 'LRCLIB synced LRC'],
                ['enableOledBlack', 'RVX OLED Black', 'True #000000 AMOLED'],
                ['enableRadioModule', 'RadioDroid Hindi', 'Radio Browser + M3U'],
                ['enableSleepTimer', 'Sleep Timer', 'Auto-pause music/FM'],
                ['enablePiP', 'Native PiP + BG', 'MediaSessionService'],
              ] as const
            ).map(([key, label, desc]) => {
              const on = Boolean(config[key]);
              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => setConfig((p) => ({ ...p, [key]: !p[key] }))}
                  className={`p-2.5 rounded-xl border text-left transition-all ${
                    on
                      ? 'bg-emerald-50/90 border-emerald-400 text-slate-900'
                      : 'bg-white/60 border-slate-200 text-slate-600'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-extrabold truncate">{label}</span>
                    <span
                      className={`text-[9.5px] font-mono font-bold ${
                        on ? 'text-emerald-700' : 'text-slate-400'
                      }`}
                    >
                      {on ? 'ON' : 'OFF'}
                    </span>
                  </div>
                  <div className="text-[10px] text-slate-600 truncate mt-0.5">{desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Quick Integration Snippet for Library Mode */}
        {config.targetType === 'library' && (
          <div className="rounded-xl bg-slate-950/95 text-slate-100 p-3.5 text-[11px] font-mono leading-relaxed overflow-x-auto">
            <div className="text-sky-300 font-semibold mb-1">
              Host App Integration (settings.gradle.kts + app/build.gradle.kts)
            </div>
            <div>include(&quot;:{safeMod}&quot;)</div>
            <div>implementation(project(&quot;:{safeMod}&quot;))</div>
            <div className="mt-1.5 text-emerald-300">
              {safePkg}.NativeYouTubeEntry.launch(context)
            </div>
          </div>
        )}
      </div>

      {/* Live Native Kotlin Source Inspector */}
      <div className="bg-white/85 backdrop-blur-md border border-white/90 shadow-sm rounded-2xl p-4 sm:p-5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
            <Code2 className="w-4 h-4 text-sky-700" />
            <span>Generated Native Kotlin Source ({generatedFiles.length} files)</span>
          </div>
          <button
            type="button"
            onClick={handleCopyCode}
            className="min-h-[34px] px-3 rounded-full crystal-orb text-[11px] font-semibold text-[#0F172A] inline-flex items-center gap-1.5"
          >
            {copiedPath === activeFile?.path ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-700" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy File</span>
              </>
            )}
          </button>
        </div>

        {/* File Selector Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {generatedFiles.map((file, idx) => {
            const shortName = file.path.split('/').pop() || file.path;
            const active = idx === selectedFileIndex;
            return (
              <button
                key={file.path}
                type="button"
                onClick={() => setSelectedFileIndex(idx)}
                className={`min-h-[34px] px-3 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all ${
                  active
                    ? 'crystal-orb-active !rounded-xl text-amber-950'
                    : 'crystal-sheer text-[#0F172A]'
                }`}
              >
                <FileCode2 className="w-3.5 h-3.5 shrink-0" />
                <span>{shortName}</span>
              </button>
            );
          })}
        </div>

        {activeFile && (
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700">
              <span className="font-mono font-semibold truncate">{activeFile.path}</span>
              <span>{activeFile.summary}</span>
            </div>
            <pre className="max-h-72 overflow-auto rounded-xl bg-slate-950/92 text-slate-100 p-3.5 text-[11px] font-mono leading-relaxed">
              <code>{activeFile.content}</code>
            </pre>
          </div>
        )}
      </div>
    </section>
  );
}
