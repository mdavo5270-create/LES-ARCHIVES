export default function PublicLoading() {
  return (
    <div className="max-w-6xl mx-auto px-4 py-10 animate-pulse space-y-6">
      <div className="h-8 w-56 bg-archive-200 rounded-full" />
      <div className="h-4 w-80 bg-archive-100 rounded-full" />
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6 pt-2">
        <div className="card h-56 bg-archive-100/70" />
        <div className="card h-56 bg-archive-100/70" />
        <div className="card h-56 bg-archive-100/70 hidden lg:block" />
      </div>
    </div>
  );
}
