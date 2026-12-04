import { createBrowserRouter, RouterProvider } from 'react-router-dom';
import Login from './pages/Login.js';
import Dashboard from './pages/Dashboard.js';
import Debug from './pages/Debug.js';

const router = createBrowserRouter([
  { path: '/', element: <Login /> },
  { path: '/dashboard', element: <Dashboard /> },
  { path: '/debug', element: <Debug /> },
]);

export default function App() {
  return <RouterProvider router={router} />;
}
