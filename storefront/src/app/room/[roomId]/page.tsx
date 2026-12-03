import { notFound } from 'next/navigation';

/**
 * Legacy Discovery Room route retired to remove unauthenticated realtime
 * presence probes and deprecated third-party embeds.
 */
export default function RetiredRoomPage() {
  notFound();
}
