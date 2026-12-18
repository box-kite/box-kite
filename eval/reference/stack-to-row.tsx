import Box from '@box-kite/react';
import Flex from '@box-kite/react/components/flex';

export default function ProfileHeader() {
  return (
    <Flex d="column" sm={{ d: 'row' }} gap={4}>
      <Box width={16} height={16} bgColor="gray-300" />
      <Box>Ada Lovelace</Box>
    </Flex>
  );
}
