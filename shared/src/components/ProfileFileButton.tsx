import { useRef } from 'react';

interface Props {
  onFiles: (files: File[]) => void;
  disabled: boolean;
  className: string;
  children: React.ReactNode;
}

type OpenFilePicker = (options: object) => Promise<{ getFile(): Promise<File> }[]>;

const ACCEPT = { 'application/pdf': ['.pdf'], 'application/zip': ['.zip'], 'text/csv': ['.csv'] };

/** Opens the file window in Downloads, where the LinkedIn PDF has just been saved. */
export function ProfileFileButton({ onFiles, disabled, className, children }: Props) {
  const input = useRef<HTMLInputElement>(null);

  const choose = async () => {
    const picker = (window as { showOpenFilePicker?: OpenFilePicker }).showOpenFilePicker;
    if (!picker) {
      input.current?.click();
      return;
    }
    try {
      const handles = await picker({
        startIn: 'downloads',
        multiple: true,
        types: [{ description: 'LinkedIn profile', accept: ACCEPT }],
      });
      onFiles(await Promise.all(handles.map((handle) => handle.getFile())));
    } catch (e) {
      // Closing the window without choosing is not an error.
      if (!(e instanceof DOMException && e.name === 'AbortError')) input.current?.click();
    }
  };

  return (
    <>
      <input
        ref={input}
        type="file"
        hidden
        multiple
        accept=".pdf,.zip,.csv"
        onChange={(e) => {
          onFiles([...(e.target.files ?? [])]);
          e.target.value = '';
        }}
      />
      <button type="button" className={className} disabled={disabled} onClick={() => void choose()}>{children}</button>
    </>
  );
}
