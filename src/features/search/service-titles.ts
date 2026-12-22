/**
 * Which line leads a service card. Pure: shared by the card and its tests.
 *
 * Demonstration records share generic names ("Waterproofing — demonstration
 * offering"), so a list of them reads as the same card repeated. For those the
 * providing organisation leads and the service name becomes the second line.
 * Every other service keeps its own name as the title.
 */
const GENERIC_NAME = /demonstration offering/i;

export function serviceTitles(service: Readonly<{ name: string; organisationName?: string | null }>): {
  title: string;
  secondary: string | null;
} {
  const organisation = service.organisationName?.trim() || null;
  if (organisation && GENERIC_NAME.test(service.name)) return { title: organisation, secondary: service.name };
  return { title: service.name, secondary: organisation };
}
