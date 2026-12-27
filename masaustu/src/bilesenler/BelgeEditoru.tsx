/** Tiptap. Düz metin alanında yalnız paragraf düzenlenir; HTML çıktısı ProseMirror şemasından geçtiği için betik taşıyamaz. */
import { EditorContent, useEditor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import { useEffect } from 'react';

const DUZ = StarterKit.configure({ blockquote: false, bold: false, bulletList: false, code: false, codeBlock: false, hardBreak: false, heading: false, horizontalRule: false, italic: false, link: false, listItem: false, listKeymap: false, orderedList: false, strike: false, trailingNode: false, underline: false });
const TAM = StarterKit.configure({ link: { openOnClick: false, protocols: ['https'] } });
const belge = (m: string) => ({ type: 'doc', content: m.split('\n').map((s) => ({ type: 'paragraph', ...(s ? { content: [{ type: 'text', text: s }] } : {}) })) });

export function MetinBelgesi({ deger, koy, ad }: { deger: string; koy: (v: string) => void; ad: string }) {
  const ed = useEditor({ extensions: [DUZ], content: belge(deger), editorProps: { attributes: { 'aria-label': ad, role: 'textbox', 'aria-multiline': 'true' } }, onUpdate: ({ editor }) => koy(editor.getText({ blockSeparator: '\n' })) });
  useEffect(() => { if (ed && !ed.isDestroyed && ed.getText({ blockSeparator: '\n' }) !== deger) ed.commands.setContent(belge(deger), { emitUpdate: false }); }, [ed, deger]);
  return <EditorContent className="belge-editoru" editor={ed} />;
}
export function HtmlBelgesi({ html, ad }: { html: string; ad: string }) {
  const ed = useEditor({ extensions: [TAM], content: html, editable: false, editorProps: { attributes: { 'aria-label': ad } } }, [html]);
  return <EditorContent className="belge-editoru salt" editor={ed} />;
}
