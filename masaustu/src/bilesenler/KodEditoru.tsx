/** Monaco: yalnız çekirdek editör, birkaç düzenleme özelliği ve sekiz sözdizimi. Dil sunucusu yüklenmez. */
import 'monaco-editor/features/bracketMatching/register.js';
import 'monaco-editor/features/clipboard/register.js';
import 'monaco-editor/features/comment/register.js';
import 'monaco-editor/features/find/register.js';
import 'monaco-editor/features/folding/register.js';
import 'monaco-editor/features/linesOperations/register.js';
import 'monaco-editor/features/multicursor/register.js';
import 'monaco-editor/languages/definitions/html/register.js';
import 'monaco-editor/languages/definitions/javascript/register.js';
import 'monaco-editor/languages/definitions/markdown/register.js';
import 'monaco-editor/languages/definitions/python/register.js';
import 'monaco-editor/languages/definitions/shell/register.js';
import 'monaco-editor/languages/definitions/sql/register.js';
import 'monaco-editor/languages/definitions/xml/register.js';
import 'monaco-editor/languages/definitions/yaml/register.js';
import { editor, KeyCode, KeyMod } from 'monaco-editor/editor/editor.api.js';
import EditorIsci from 'monaco-editor/editor/editor.worker.js?worker';
import { useEffect, useRef } from 'react';
import { b } from '../tasarim/tema';

(self as any).MonacoEnvironment = { getWorker: () => new EditorIsci() };
let temaKuruldu = false;
function temaKur() {
  if (temaKuruldu) return;
  temaKuruldu = true;
  editor.defineTheme('skillpack', { base: 'vs-dark', inherit: true, rules: [], colors: {
    'editor.background': b('zemin-derin'), 'editor.foreground': b('metin'), 'editorLineNumber.foreground': b('metin-3'), 'editorCursor.foreground': b('vurgu'),
    'editor.lineHighlightBackground': b('yuzey'), 'editorWidget.background': b('yuzey-2'), 'editorWidget.border': b('cizgi'), 'input.background': b('zemin-derin'), focusBorder: b('vurgu'),
  } });
}

export default function KodEditoru({ deger, koy, dil = 'plaintext', ad, salt, enAz = 90, enCok = 420 }: { deger: string; koy?: (v: string) => void; dil?: string; ad: string; salt?: boolean; enAz?: number; enCok?: number }) {
  const kutu = useRef<HTMLDivElement>(null);
  const ed = useRef<editor.IStandaloneCodeEditor>(null);
  const koyRef = useRef(koy);
  koyRef.current = koy;
  useEffect(() => {
    temaKur();
    const e = editor.create(kutu.current!, {
      value: deger, language: dil === 'json' ? 'javascript' : dil, theme: 'skillpack', readOnly: salt, ariaLabel: ad, automaticLayout: true, minimap: { enabled: false },
      fontFamily: b('yazi-sabit'), fontSize: 13, scrollBeyondLastLine: false, wordWrap: 'on', lineNumbersMinChars: 3, renderLineHighlight: salt ? 'none' : 'line',
      scrollbar: { alwaysConsumeMouseWheel: false }, tabFocusMode: salt,
    });
    ed.current = e;
    const boy = () => { kutu.current!.style.height = `${Math.min(enCok, Math.max(enAz, e.getContentHeight()))}px`; e.layout(); };
    boy();
    const d1 = e.onDidContentSizeChange(boy);
    const d2 = e.onDidChangeModelContent(() => koyRef.current?.(e.getValue()));
    // Klavye kullanıcısı editörde hapsolmasın: Ctrl+M ile Tab odağı taşır (Monaco'nun kendi kısayolu).
    e.addAction({ id: 'odak', label: 'Tab odağı taşısın', keybindings: [KeyMod.CtrlCmd | KeyCode.KeyM], run: () => e.updateOptions({ tabFocusMode: true }) });
    return () => { d1.dispose(); d2.dispose(); e.getModel()?.dispose(); e.dispose(); };
  // eslint-disable-next-line
  }, [dil, salt]);
  useEffect(() => { if (ed.current && ed.current.getValue() !== deger) ed.current.setValue(deger); }, [deger]);
  return <div className="editor-kutusu" ref={kutu} />;
}
