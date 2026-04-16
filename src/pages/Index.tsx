import { Navigate } from "react-router-dom";

// Index now just redirects — Landing is the public entry on "/"
const Index = () => <Navigate to="/" replace />;
export default Index;
