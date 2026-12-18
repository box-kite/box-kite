import Flex from '@box-kite/react/components/flex';
import Switch from '@box-kite/react/components/switch';

export default function NotificationSetting() {
  return (
    <Flex ai="center" py={3}>
      <Switch name="emailNotifications" label="Email notifications" defaultChecked />
    </Flex>
  );
}
