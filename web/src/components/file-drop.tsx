"use client";

import { useRef, useState } from "react";

export function FileDrop({
  files,
  onFiles,
}: {
  files: File[];
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div>
      <div
        className={`filedrop${dragging ? " filedrop--over" : ""}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          onFiles(Array.from(e.dataTransfer.files));
        }}
        onClick={() => inputRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") inputRef.current?.click();
        }}
      >
        <span className="mono" style={{ fontSize: 12 }}>
          Drop offering documents here, or click to choose PDFs
        </span>
        <span className="mono muted" style={{ fontSize: 11, marginTop: 4, display: "block" }}>
          up to 5 files · 10MB each · PDF only
        </span>
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf"
          multiple
          hidden
          onChange={(e) => onFiles(Array.from(e.target.files ?? []))}
        />
      </div>
      {files.length > 0 ? (
        <ul className="filelist">
          {files.map((f) => (
            <li key={`${f.name}-${f.size}`}>
              <span>{f.name}</span>
              <span className="mono muted">{(f.size / 1024).toFixed(0)} KB</span>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
