import { Text } from '@radix-ui/themes';
import type { components } from './api/schema';
import { namedTimeZone } from './schedule-generator';

export function JobCalendarTimes({
  preview,
}: {
  preview: components['schemas']['SchedulePreview'];
}) {
  const zone = namedTimeZone(preview.time_zone);
  const utc = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'long',
    timeZone: 'UTC',
  });
  const local =
    zone && zone !== 'UTC'
      ? new Intl.DateTimeFormat(undefined, {
          dateStyle: 'medium',
          timeStyle: 'long',
          timeZone: zone,
        })
      : undefined;
  return (
    <>
      <Text as="p" size="1" color="gray">
        Schedule uses {preview.time_zone}. Calculated at{' '}
        <time dateTime={preview.calculated_at}>{utc.format(new Date(preview.calculated_at))}</time>.
      </Text>
      <ol className="schedule-times">
        {preview.upcoming.map((at) => (
          <li key={at}>
            <time dateTime={at}>
              {local ? local.format(new Date(at)) : utc.format(new Date(at))}
            </time>
            {local && <> · {utc.format(new Date(at))}</>}
          </li>
        ))}
      </ol>
      <Text as="p" size="1" color="gray">
        These are calendar times. Actual starts depend on the active definition, execution controls
        and admission.
      </Text>
    </>
  );
}
