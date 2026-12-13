import { Link } from 'react-router';
import { Logo } from '../components/common/Brand.jsx';
import { Illustration } from '../components/common/States.jsx';
import { Button } from '../components/common/ui.jsx';

export default function NotFoundPage() {
  return (
    <div className="graph-paper flex min-h-screen flex-col items-center justify-center px-6 text-center">
      <div className="panel flex w-full max-w-md flex-col items-center px-8 py-12">
        <Logo className="mb-8" />
        <Illustration name="filter" className="mb-6" />
        <p className="font-mono text-[12px] text-fail">404 · no route matched</p>
        <h1 className="mt-2 font-display text-[30px] leading-tight">Signal lost.</h1>
        <p className="mt-2 text-[13.5px] text-muted">The link may be broken, or the page may have moved.</p>
        <Link to="/" className="mt-6"><Button variant="primary">Back to HookTrace</Button></Link>
      </div>
    </div>
  );
}
