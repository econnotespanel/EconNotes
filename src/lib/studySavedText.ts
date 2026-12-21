import { uncertainLine } from './sourceReadability';
import type { StudyMaterial } from '@/types/study';
import { restoreTurkish } from './studyText';

// Historical summaries contain multiple copies of a passage (evidence, quizzes,
// headings and the embedded video). Repair text consistently without rewriting
// the database, modifying identifiers or changing any answers or page indices.
function repair(value: unknown): unknown {
  if (typeof value === 'string') {
    if (/^(?:data:|https?:|blob:)/i.test(value) || !/(?:[^\P{Cc}\r\n\t]|[§³˘˙¸])/u.test(value)) return value;
    return restoreTurkish(value);
  }
  if (Array.isArray(value)) return value.map(repair);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [
      key, /(?:id|url|fingerprint|base64|metadata)$/i.test(key) ? child : repair(child),
    ]));
  }
  return value;
}

export function restoreStudyMaterial(material: StudyMaterial): StudyMaterial {
  if (material.material_type !== 'summary' && material.material_type !== 'video') return material;
  return { ...material, title: restoreTurkish(material.title || ''), content: repair(material.content) as StudyMaterial['content'] };
}

// Inspect the material once, including sections outside the visible preview,
// answer keys and an embedded lesson. Never index a damaged copy as evidence.
const checked = new WeakMap<object, boolean>();
function unreliable(value: unknown): boolean {
  if (typeof value === 'string') {
    return !/^(data:|https?:|blob:)/.test(value) && value.split(/\r?\n/).some(uncertainLine);
  }
  if (Array.isArray(value)) return value.some(unreliable);
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key, child]) =>
    !/(?:id|url|fingerprint|base64|metadata|documentProfile|qualityAudit|extractionNotices)$/i.test(key) && unreliable(child));
}

export function damagedStudyMaterial(material: StudyMaterial) {
  const content = material.content;
  if (!content || typeof content !== 'object') return false;
  if (!checked.has(content)) checked.set(content, unreliable(content));
  return checked.get(content) === true;
}
