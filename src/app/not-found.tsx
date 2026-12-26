import Link from "next/link";

export default function NotFound() {
  return (
    <main className="mx-auto max-w-md px-4 py-16">
      <h1 className="text-2xl">This ticket link does not work</h1>
      <p className="mt-3">Check the link or scan the QR code again. Staff at the desk can show it to you.</p>
      <Link href="/board" className="btn mt-6">See the waiting room board</Link>
    </main>
  );
}
