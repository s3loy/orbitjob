import { Box, Heading, Text } from '@radix-ui/themes';
import { Network } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useSession } from './session';

export function JobCreationUnavailable() {
  const { account } = useSession();
  return (
    <Box asChild mb="4">
      <section className="overview-environment" aria-label="Job creation setup">
        <Network size={18} aria-hidden />
        <div>
          <Heading as="h2" size="3">
            No execution namespace connected
          </Heading>
          <Text as="p" size="2" color="gray">
            The installation must assign a Kubernetes execution namespace to this workspace before
            you can create a job.
          </Text>
          {account?.user?.installation_admin ? (
            <Link to="/administration?panel=tenants" className="text-link">
              Review workspace setup
            </Link>
          ) : (
            <Link to="/connection" className="text-link">
              View workspace connection
            </Link>
          )}
        </div>
      </section>
    </Box>
  );
}
