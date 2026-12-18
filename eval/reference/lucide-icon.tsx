import Flex from '@box-kite/react/components/flex';
import Icon from '@box-kite/react/components/icon';
import { Sun } from 'lucide-react';

export default function Sunny() {
  return (
    <Flex ai="center" gap={2}>
      <Icon size={5} color="amber-500">
        <Sun />
      </Icon>
      Sunny
    </Flex>
  );
}
