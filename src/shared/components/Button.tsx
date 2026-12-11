"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

type ButtonVariant = "primary" | "secondary" | "outlinePrimary" | "danger" | "dangerOutline" | "warning" | "ghost" | "dark";
type ButtonSize = "sm" | "md";

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
	variant?: ButtonVariant;
	size?: ButtonSize;
};

const baseClassName =
	"inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#39724b]/35 disabled:cursor-not-allowed disabled:opacity-60";

const sizeClassNames: Record<ButtonSize, string> = {
	sm: "h-9 px-3 text-xs",
	md: "h-10 px-4 text-sm",
};

const variantClassNames: Record<ButtonVariant, string> = {
	primary: "bg-[#39724b] text-white hover:bg-[#2f603e]",
	secondary: "border border-[#d8d8d1] bg-white text-[#343630] hover:bg-[#f4f4f0]",
	outlinePrimary: "border border-[#39724b] bg-white text-[#39724b] hover:bg-[#eef5f0]",
	danger: "bg-[#a34d42] text-white hover:bg-[#883c33]",
	dangerOutline: "border border-[#f0d3cf] bg-white text-[#a34d42] hover:bg-[#fdf1ef]",
	warning: "bg-[#93651e] text-white hover:bg-[#7b5318]",
	ghost: "text-[#64665f] hover:bg-[#f0f0ec]",
	dark: "bg-[#20221f] text-white hover:bg-[#353832]",
};

export function Button({
	variant = "secondary",
	size = "md",
	type = "button",
	className = "",
	...props
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${baseClassName} ${sizeClassNames[size]} ${variantClassNames[variant]} ${className}`}
			{...props}
		/>
	);
}

type ModalActionsProps = {
	children: ReactNode;
	className?: string;
};

/** Right-aligned action row for detail dialogs. Buttons stack full-width on mobile. */
export function ModalActions({ children, className = "" }: ModalActionsProps) {
	return (
		<div
			className={`flex flex-col-reverse gap-2 border-t border-[#eeeeea] pt-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-end ${className}`}
		>
			{children}
		</div>
	);
}

/** Full-bleed footer for form dialogs. */
export function ModalFooter({ children, className = "" }: ModalActionsProps) {
	return (
		<div
			className={`flex shrink-0 flex-col-reverse gap-2 border-t border-[#e8e8e2] bg-[#fafaf8] px-5 py-4 sm:flex-row sm:items-center sm:justify-end ${className}`}
		>
			{children}
		</div>
	);
}
