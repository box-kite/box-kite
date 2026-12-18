import Button from '@box-kite/react/components/button';
import Menu from '@box-kite/react/components/menu';

export default function RowActions() {
  return (
    <Menu trigger={(trigger) => <Button {...trigger}>Actions</Button>}>
      <Menu.Item>Edit</Menu.Item>
      <Menu.Item>Duplicate</Menu.Item>
      <Menu.Item>Delete</Menu.Item>
    </Menu>
  );
}
