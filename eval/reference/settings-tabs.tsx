import Tabs from '@box-kite/react/components/tabs';

export default function SettingsTabs() {
  return (
    <Tabs defaultValue="account">
      <Tabs.List label="Settings">
        <Tabs.Tab value="account">Account</Tabs.Tab>
        <Tabs.Tab value="password">Password</Tabs.Tab>
      </Tabs.List>
      <Tabs.Panel value="account">Your account</Tabs.Panel>
      <Tabs.Panel value="password">Change your password</Tabs.Panel>
    </Tabs>
  );
}
