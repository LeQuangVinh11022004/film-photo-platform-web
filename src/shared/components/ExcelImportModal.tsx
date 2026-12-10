"use client";

import { useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload, X } from "lucide-react";
import { Button } from "@/shared/components/Button";

export type ExcelColumnDef = {
	key: string;
	label: string;
	required?: boolean;
	example: string;
};

export type ParsedExcelRow<T> = {
	rowNumber: number;
	raw: Record<string, string>;
	parsed?: T;
	error?: string;
};

type ExcelImportModalProps<T> = {
	open: boolean;
	title: string;
	description: string;
	templateFilename: string;
	columns: ExcelColumnDef[];
	parseRow: (raw: Record<string, string>, rowNumber: number) => { parsed?: T; error?: string };
	importRow: (item: T) => Promise<void>;
	onClose: () => void;
	onCompleted: (importedCount: number) => void;
};

export function ExcelImportModal<T>({
	open,
	title,
	description,
	templateFilename,
	columns,
	parseRow,
	importRow,
	onClose,
	onCompleted,
}: ExcelImportModalProps<T>) {
	const fileInputRef = useRef<HTMLInputElement | null>(null);
	const [fileName, setFileName] = useState("");
	const [rows, setRows] = useState<ParsedExcelRow<T>[]>([]);
	const [parseError, setParseError] = useState("");
	const [importing, setImporting] = useState(false);
	const [progress, setProgress] = useState({ done: 0, total: 0, succeeded: 0, failed: 0 });
	const [rowFailures, setRowFailures] = useState<string[]>([]);

	if (!open) return null;

	const validRows = rows.filter((r) => r.parsed !== undefined && !r.error);
	const invalidRows = rows.filter((r) => Boolean(r.error));

	async function handleDownloadTemplate() {
		const XLSX = await import("xlsx");
		const headerRow: Record<string, string> = {};
		for (const col of columns) {
			headerRow[col.key] = col.example;
		}
		const worksheet = XLSX.utils.json_to_sheet([headerRow], {
			header: columns.map((c) => c.key),
		});
		const workbook = XLSX.utils.book_new();
		XLSX.utils.book_append_sheet(workbook, worksheet, "Template");
		XLSX.writeFile(workbook, templateFilename.endsWith(".xlsx") ? templateFilename : `${templateFilename}.xlsx`);
	}

	async function handleFileSelect(file: File | null) {
		if (!file) return;
		setParseError("");
		setRowFailures([]);
		setProgress({ done: 0, total: 0, succeeded: 0, failed: 0 });
		setFileName(file.name);
		try {
			const XLSX = await import("xlsx");
			const buffer = await file.arrayBuffer();
			const workbook = XLSX.read(buffer, { type: "array" });
			const firstSheet = workbook.SheetNames[0];
			if (!firstSheet) {
				setParseError("The uploaded workbook has no sheets.");
				setRows([]);
				return;
			}
			const sheet = workbook.Sheets[firstSheet];
			const jsonRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
			if (jsonRows.length === 0) {
				setParseError("No data rows found. Make sure row 1 contains the template column headers.");
				setRows([]);
				return;
			}
			const parsed: ParsedExcelRow<T>[] = jsonRows.map((record, index) => {
				const normalized: Record<string, string> = {};
				for (const [k, v] of Object.entries(record)) {
					normalized[k.trim().toLowerCase()] = String(v ?? "").trim();
				}
				const result = parseRow(normalized, index + 2);
				return {
					rowNumber: index + 2,
					raw: normalized,
					parsed: result.parsed,
					error: result.error,
				};
			});
			setRows(parsed);
		} catch {
			setParseError("Could not read this file. Please upload a valid .xlsx, .xls, or .csv file.");
			setRows([]);
		} finally {
			if (fileInputRef.current) fileInputRef.current.value = "";
		}
	}

	async function handleImport() {
		if (validRows.length === 0) return;
		setImporting(true);
		setRowFailures([]);
		const failures: string[] = [];
		let succeeded = 0;
		let failed = 0;
		setProgress({ done: 0, total: validRows.length, succeeded: 0, failed: 0 });

		for (let i = 0; i < validRows.length; i++) {
			const item = validRows[i];
			try {
				await importRow(item.parsed as T);
				succeeded++;
			} catch (err: unknown) {
				failed++;
				const msg =
					typeof err === "object" &&
					err !== null &&
					"response" in err &&
					typeof (err as { response?: { data?: { message?: string } } }).response?.data?.message === "string"
						? (err as { response: { data: { message: string } } }).response.data.message
						: err instanceof Error
							? err.message
							: "Failed to import";
				failures.push(`Row ${item.rowNumber}: ${msg}`);
			}
			setProgress({ done: i + 1, total: validRows.length, succeeded, failed });
		}

		setRowFailures(failures);
		setImporting(false);
		if (succeeded > 0) {
			onCompleted(succeeded);
		}
	}

	return (
		<div
			className="fixed inset-0 z-50 flex items-center justify-center bg-[#171815]/45 p-4"
			onClick={() => {
				if (!importing) onClose();
			}}
		>
			<section
				role="dialog"
				aria-modal="true"
				className="flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-[#e0e0da] bg-white shadow-2xl"
				onClick={(e) => e.stopPropagation()}
			>
				<header className="flex items-start justify-between gap-4 border-b border-[#e8e8e2] px-6 py-4">
					<div className="flex items-center gap-3">
						<span className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#e5f0e8] text-[#39724b]">
							<FileSpreadsheet size={20} />
						</span>
						<div>
							<h2 className="text-lg font-semibold text-[#20221f]">{title}</h2>
							<p className="mt-0.5 text-sm text-[#686a64]">{description}</p>
						</div>
					</div>
					<button
						type="button"
						disabled={importing}
						onClick={onClose}
						aria-label="Close import dialog"
						className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[#686a64] hover:bg-[#f0f0ec] disabled:opacity-50"
					>
						<X size={18} />
					</button>
				</header>

				<div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-6">
					{/* Step 1: Download Template & Upload File */}
					<div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#e5e8e2] bg-[#f8faf7] p-4">
						<div>
							<p className="text-sm font-semibold text-[#20221f]">1. Download Excel template</p>
							<p className="mt-0.5 text-xs text-[#686a64]">
								Columns: {columns.map((c) => `${c.key}${c.required ? "*" : ""}`).join(", ")}
							</p>
						</div>
						<Button type="button" variant="outlinePrimary" onClick={() => void handleDownloadTemplate()}>
							<Download size={16} />
							Download .xlsx Template
						</Button>
					</div>

					<div className="rounded-lg border-2 border-dashed border-[#d5dbd2] bg-[#fafbf9] p-6 text-center">
						<input
							ref={fileInputRef}
							type="file"
							accept=".xlsx,.xls,.csv"
							disabled={importing}
							onChange={(e) => void handleFileSelect(e.target.files?.[0] ?? null)}
							className="hidden"
						/>
						<Upload size={24} className="mx-auto text-[#39724b]" />
						<p className="mt-2 text-sm font-semibold text-[#20221f]">
							{fileName ? `Selected: ${fileName}` : "2. Upload filled Excel (.xlsx, .xls) or CSV file"}
						</p>
						<Button
							type="button"
							variant="dark"
							className="mt-3"
							disabled={importing}
							onClick={() => fileInputRef.current?.click()}
						>
							<Upload size={15} />
							Choose Excel / CSV File
						</Button>
					</div>

					{parseError && (
						<p role="alert" className="rounded-md border border-[#f0d3cf] bg-[#fdf1ef] px-4 py-3 text-sm text-[#7d372f]">
							{parseError}
						</p>
					)}

					{rows.length > 0 && (
						<div className="space-y-3">
							<div className="flex flex-wrap items-center gap-3 text-sm">
								<span className="inline-flex items-center gap-1.5 rounded-full bg-[#e5f0e8] px-3 py-1 font-semibold text-[#39724b]">
									<CheckCircle2 size={14} />
									{validRows.length} valid rows
								</span>
								{invalidRows.length > 0 && (
									<span className="inline-flex items-center gap-1.5 rounded-full bg-[#fdf1ef] px-3 py-1 font-semibold text-[#a34d42]">
										<AlertCircle size={14} />
										{invalidRows.length} invalid rows (skipped)
									</span>
								)}
							</div>

							<div className="max-h-56 overflow-auto rounded-lg border border-[#e5e6e0]">
								<table className="w-full border-collapse text-left text-xs">
									<thead className="sticky top-0 bg-[#f8f8f5] font-semibold uppercase text-[#64665f]">
										<tr>
											<th className="px-3 py-2">Row</th>
											{columns.slice(0, 4).map((c) => (
												<th key={c.key} className="px-3 py-2">
													{c.label}
												</th>
											))}
											<th className="px-3 py-2">Validation</th>
										</tr>
									</thead>
									<tbody className="divide-y divide-[#eeeeea]">
										{rows.slice(0, 50).map((row) => (
											<tr key={row.rowNumber} className={row.error ? "bg-[#fdf7f6]" : "bg-white"}>
												<td className="px-3 py-2 font-mono text-[#64665f]">#{row.rowNumber}</td>
												{columns.slice(0, 4).map((c) => (
													<td key={c.key} className="max-w-36 truncate px-3 py-2 text-[#343630]">
														{row.raw[c.key.toLowerCase()] || "—"}
													</td>
												))}
												<td className="px-3 py-2">
													{row.error ? (
														<span className="font-medium text-[#a34d42]">{row.error}</span>
													) : (
														<span className="font-semibold text-[#39724b]">Ready</span>
													)}
												</td>
											</tr>
										))}
									</tbody>
								</table>
							</div>
						</div>
					)}

					{progress.total > 0 && (
						<div className="rounded-lg border border-[#dce6de] bg-[#f4f8f5] p-4 text-sm">
							<p className="font-semibold text-[#20221f]">
								Import progress: {progress.done}/{progress.total} ·{" "}
								<span className="text-[#39724b]">{progress.succeeded} succeeded</span>
								{progress.failed > 0 && (
									<>
										{" · "}
										<span className="text-[#a34d42]">{progress.failed} failed</span>
									</>
								)}
							</p>
							{rowFailures.length > 0 && (
								<ul className="mt-2 max-h-28 space-y-1 overflow-y-auto text-xs text-[#a34d42]">
									{rowFailures.map((f) => (
										<li key={f}>{f}</li>
									))}
								</ul>
							)}
						</div>
					)}
				</div>

				<footer className="flex flex-col-reverse gap-2 border-t border-[#e8e8e2] bg-[#fafaf8] px-6 py-4 sm:flex-row sm:items-center sm:justify-end">
					<Button type="button" variant="secondary" disabled={importing} onClick={onClose}>
						Close
					</Button>
					<Button
						type="button"
						variant="primary"
						disabled={importing || validRows.length === 0}
						onClick={() => void handleImport()}
					>
						<FileSpreadsheet size={16} />
						{importing ? `Importing (${progress.done}/${progress.total})…` : `Import ${validRows.length} Valid Row(s)`}
					</Button>
				</footer>
			</section>
		</div>
	);
}
