import Icon from '../../components/Icon.jsx';

// One seat per team member: filled seats are taken, open ones are free.
export default function Seats({ taken, total }) {
  return (
    <span className="seats" role="img" aria-label={`${taken} of ${total} places taken`}>
      {Array.from({ length: total }, (_, i) => <span key={i} className={i < taken ? 'taken' : ''}>{i < taken && <Icon name="user" />}</span>)}
    </span>
  );
}
