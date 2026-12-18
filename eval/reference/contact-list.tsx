import List from '@box-kite/react/components/list';

const contacts = [
  { name: 'Ada Lovelace', email: 'ada@example.com' },
  { name: 'Alan Turing', email: 'alan@example.com' },
  { name: 'Grace Hopper', email: 'grace@example.com' },
];

export default function Contacts() {
  return (
    <List variant="card">
      {contacts.map((contact) => (
        <List.Item key={contact.email}>
          <List.Content>
            <List.Title>
              <List.Action props={{ href: `/contacts/${contact.name.split(' ')[0].toLowerCase()}` }}>{contact.name}</List.Action>
            </List.Title>
            <List.Description>{contact.email}</List.Description>
          </List.Content>
        </List.Item>
      ))}
    </List>
  );
}
