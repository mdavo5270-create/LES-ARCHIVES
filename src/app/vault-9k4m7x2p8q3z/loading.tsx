export default function AdminLoading() {
  return (
    <div className="p-6 space-y-6 animate-pulse">
      <div className="h-8 w-48 bg-archive-200 rounded-full" />
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="card h-28 bg-archive-100/70" />
        <div className="card h-28 bg-archive-100/70" />
        <div className="card h-28 bg-archive-100/70" />
      </div>
      <div className="card h-64 bg-archive-100/70" />
    </div>
  );
}
