// Shared by the sign-in pages: the campus gate, with the form on a sheet in front of it.
import Campus from '../../components/campus/Campus.jsx';
import Icon from '../../components/Icon.jsx';

export default function AuthShell({ children }) {
  return (
    <div className="auth">
      <Campus place="gate" className="auth-view" />
      <div className="auth-form">
        <p className="auth-name">Your <b>NUST</b></p>
        {children}
        <ul className="auth-facts">
          <li><Icon name="check" />Only verified NUST emails can join</li>
          <li><Icon name="check" />Phone numbers stay private until you approve</li>
          <li><Icon name="check" />Menus and listings are open without an account</li>
        </ul>
      </div>
    </div>
  );
}
