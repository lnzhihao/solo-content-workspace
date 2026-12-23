export function todayNewProjectKeys(projects, now = Date.now()) {
  const dateKey = value => {
    if (typeof value === 'string') {
      if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return value;
      if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(value)) {
        value = value.replace(' ', 'T') + '+08:00';
      }
      value = Date.parse(value);
    }
    return Number.isFinite(value) ? new Date(value + 8 * 3600_000).toISOString().slice(0, 10) : '';
  };
  const today = dateKey(now);
  const keys = new Set();
  for (const project of projects || []) {
    const id = String(project?.videoId || project?.id || '').trim();
    if (!id || !(project.finalDriveId || project.finalVideoUrl || project.finalSrc || project.cloudSync?.finalDriveId
      || project.cloudSync?.finalStreamUrl || project.mergedClips?.some(clip => clip?.driveId || clip?.streamUrl))) continue;
    const numberedDate = /^vid-(\d{4})(\d{2})(\d{2})-\d+$/i.exec(id);
    const workDay = dateKey(project.workDate)
      || (numberedDate ? numberedDate.slice(1).join('-') : dateKey(project.createdAt));
    if (workDay === today) keys.add(id);
  }
  return keys;
}
