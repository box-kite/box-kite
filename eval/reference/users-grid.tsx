import DataGrid from '@box-kite/react/components/dataGrid';

interface User {
  id: number;
  name: string;
  email: string;
  role: string;
}

const users: User[] = [
  { id: 1, name: 'Ada Lovelace', email: 'ada@example.com', role: 'Admin' },
  { id: 2, name: 'Alan Turing', email: 'alan@example.com', role: 'Editor' },
  { id: 3, name: 'Grace Hopper', email: 'grace@example.com', role: 'Viewer' },
];

export default function UsersGrid() {
  return (
    <DataGrid<User>
      data={users}
      def={{
        rowKey: 'id',
        columns: [
          { key: 'name', header: 'Name' },
          { key: 'email', header: 'Email' },
          { key: 'role', header: 'Role' },
        ],
      }}
    />
  );
}
