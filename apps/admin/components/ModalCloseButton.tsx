"use client";
import Button from "./Button";
import CloseIcon from "./CloseIcon";

export default function ModalCloseButton({ onClick, label = "Close dialog" }: { onClick: () => void; label?: string }) {
  return <Button variant="icon" onClick={onClick} aria-label={label} title={label}><CloseIcon /></Button>;
}
