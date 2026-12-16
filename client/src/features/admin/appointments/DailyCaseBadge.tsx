export function DailyCaseBadge({ number }: { number?: number }) {
  if (!number) return null;

  return (
    <span className="awaiting-badge-turn" title="ترتيب تسجيل الحالة في هذا اليوم">
      الحالة <bdi dir="ltr">#{number}</bdi>
    </span>
  );
}
