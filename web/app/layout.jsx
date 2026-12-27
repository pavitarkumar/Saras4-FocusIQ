import "./style.css";
export const metadata = {
  title: "FocusIQ · Student workspace",
  description: "Explore screen time and plan study routines.",
};
export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
