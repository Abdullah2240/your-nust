import { Link } from 'react-router';
import { Card, Chip, StatusDot } from '../../components/ui.jsx';
import Icon from '../../components/Icon.jsx';
import { formatRelative } from '../../lib/format.js';

// Category icons, the same mapping as the prototype.
export const CATEGORY_ICON = {
  Electronics: 'plug',
  Personal: 'key',
  Documents: 'card',
  Clothing: 'shirt',
  Other: 'lost',
};

export default function LostItemCard({ item }) {
  return (
    <Card as="article" className="link lost-card">
      <Link className="lost-card-link" to={`/lost-found/${item.id}`}>
        <div className="thumb">
          {item.imageUrl
            ? <img src={item.imageUrl} alt="" />
            : <span className={`map-pin ${item.type === 'Found' ? 'found' : ''}`}><Icon name={CATEGORY_ICON[item.category] || 'lost'} /></span>}
        </div>
        <div className="card-body">
          <h2 className="h3">{item.itemName}</h2>
          <span className="meta">{item.location} · {formatRelative(item.date)}</span>
          <span><Chip>{item.type}</Chip></span>
          <div className="card-foot">
            <StatusDot status={item.status} />
            <span className="textlink">View<Icon name="arrow" /></span>
          </div>
        </div>
      </Link>
    </Card>
  );
}
