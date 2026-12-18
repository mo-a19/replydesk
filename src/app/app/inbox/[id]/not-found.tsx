import Link from "next/link";

export default function ConversationNotFound() {
  return (
    <div className="place-self-center p-8 text-center">
      <p className="text-muted">This conversation no longer exists.</p>
      <Link href="/app/inbox" className="mt-2 inline-block font-medium text-teal">Back to inbox</Link>
    </div>
  );
}
