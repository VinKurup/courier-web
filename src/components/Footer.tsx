import { Link } from "@tanstack/react-router";

export default function Footer() {
  return (
    <footer className="border-t border-[var(--color-border)] bg-white py-10 text-center text-sm text-[var(--color-muted)]">
      <div className="mx-auto max-w-6xl px-4">
        <p className="font-medium text-[var(--color-primary)]">RunYourTable</p>
        <p className="mt-1">Digital infrastructure for Edmonton restaurants.</p>
        <p className="mt-4 flex justify-center gap-4">
          <Link
            to="/privacy"
            className="underline hover:text-[var(--color-primary)]"
          >
            Privacy Policy
          </Link>
          <Link
            to="/terms"
            className="underline hover:text-[var(--color-primary)]"
          >
            Terms of Service
          </Link>
        </p>
        <p className="mt-4 text-xs">
          &copy; {new Date().getFullYear()} RunYourTable. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
