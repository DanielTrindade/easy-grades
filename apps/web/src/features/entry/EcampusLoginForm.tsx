import { isValidCpf, type ErrorCode } from '@easy-grades/core';
import { CircleX, Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { ATTENTION_STYLE } from '@/components/state-style';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PRIVACY_HASH } from '@/lib/use-hash-view';
import { cn } from '@/lib/utils';
import { formatCpf } from './cpf-mask';

export interface LoginInput {
  cpf: string;
  senha: string;
  ephemeral: boolean;
}

interface EcampusLoginFormProps {
  variant: 'entry' | 'refresh';
  busy: boolean;
  online: boolean;
  error: { code: ErrorCode; message: string } | null;
  /** The CPF of the last attempt, so a wrong password does not cost the student both fields. */
  defaultCpf?: string;
  onSubmit: (input: LoginInput) => void;
}

// The patched Input drops to 14 px from md; these fields keep the body size, as the sign-in is the screen's task.
const FIELD_SIZE = 'h-12 text-body md:text-body';

function FieldError({ id, message }: { id: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={id} className="pl-4 text-footnote text-danger">
      {message}
    </p>
  );
}

function LockNotice({ message }: { message: string }) {
  const Icon = ATTENTION_STYLE.icon;
  return (
    <p role="alert" className={cn('flex gap-2.5 rounded-group p-4 text-subhead', ATTENTION_STYLE.badge)}>
      <Icon aria-hidden className={cn('mt-0.5 size-5 shrink-0', ATTENTION_STYLE.iconColor)} />
      <span>{message}</span>
    </p>
  );
}

interface PasswordFieldProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
  disabled: boolean;
}

function PasswordField({ id, value, onChange, error, disabled }: PasswordFieldProps) {
  const [shown, setShown] = useState(false);
  return (
    <div className="grid gap-2">
      <Label htmlFor={id} className="text-subhead">
        Senha do e-Campus
      </Label>
      <div className="relative">
        <Input
          id={id}
          name="password"
          type={shown ? 'text' : 'password'}
          className={cn(FIELD_SIZE, 'pr-12 [&::-ms-reveal]:hidden')}
          autoComplete="current-password"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          disabled={disabled}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="absolute top-1/2 right-1 size-11 -translate-y-1/2 text-ink-muted"
          aria-label={shown ? 'Ocultar senha' : 'Mostrar senha'}
          disabled={disabled}
          onClick={() => setShown((current) => !current)}
        >
          {shown ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
        </Button>
      </div>
      <FieldError id={`${id}-error`} message={error} />
    </div>
  );
}

interface NoSaveOptionProps {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
}

function NoSaveOption({ id, checked, onChange, disabled }: NoSaveOptionProps) {
  return (
    <div className="flex items-start gap-3">
      <Checkbox
        id={id}
        className="mt-0.5 size-5"
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        aria-describedby={`${id}-help`}
        disabled={disabled}
      />
      <div className="grid gap-0.5">
        <Label htmlFor={id} className="text-subhead font-normal">
          Não salvar neste aparelho
        </Label>
        <p id={`${id}-help`} className="text-footnote text-ink-muted">
          Para computador compartilhado: os dados somem ao fechar a aba.
        </p>
      </div>
    </div>
  );
}

function PrivacyNotice({ variant }: { variant: EcampusLoginFormProps['variant'] }) {
  return (
    <p className="flex gap-2.5 text-footnote text-ink-muted">
      <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
      <span>
        {variant === 'refresh'
          ? 'O gerenciador de senhas do navegador pode preencher para você. Nós não guardamos a senha.'
          : 'Sua senha vai direto ao e-Campus e não fica guardada. A UFAM não autoriza apps de terceiros: use por sua conta.'}{' '}
        <a href={PRIVACY_HASH} className="font-semibold text-pen-ink underline-offset-2 hover:underline">
          Como tratamos seus dados
        </a>
      </span>
    </p>
  );
}

export function EcampusLoginForm({ variant, busy, online, error, defaultCpf = '', onSubmit }: EcampusLoginFormProps) {
  const id = useId();
  const [cpf, setCpf] = useState(defaultCpf);
  const [senha, setSenha] = useState('');
  const [ephemeral, setEphemeral] = useState(false);
  const [cpfError, setCpfError] = useState<string | null>(null);
  const lockMessage = error?.code === 'ECAMPUS_LOCK_GUARD' ? error.message : null;
  const passwordMessage = error?.code === 'ECAMPUS_AUTH' ? error.message : null;
  const otherMessage = error && !lockMessage && !passwordMessage ? error.message : null;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isValidCpf(cpf)) {
      setCpfError('CPF inválido.');
      return;
    }
    setCpfError(null);
    onSubmit({ cpf, senha, ephemeral });
  }

  return (
    <form onSubmit={handleSubmit} noValidate aria-busy={busy} className="grid gap-4">
      {lockMessage && <LockNotice message={lockMessage} />}

      <div className="grid gap-2">
        <Label htmlFor={`${id}-cpf`} className="text-subhead">
          CPF
        </Label>
        <Input
          id={`${id}-cpf`}
          name="username"
          className={FIELD_SIZE}
          autoComplete="username"
          inputMode="numeric"
          value={cpf}
          onChange={(event) => setCpf(formatCpf(event.target.value))}
          aria-invalid={cpfError ? true : undefined}
          aria-describedby={cpfError ? `${id}-cpf-error` : undefined}
          disabled={busy}
        />
        <FieldError id={`${id}-cpf-error`} message={cpfError} />
      </div>

      <PasswordField id={`${id}-senha`} value={senha} onChange={setSenha} error={passwordMessage} disabled={busy} />

      {variant === 'entry' && <NoSaveOption id={`${id}-nosave`} checked={ephemeral} onChange={setEphemeral} disabled={busy} />}

      {otherMessage && (
        <p role="alert" className="flex gap-2.5 rounded-group bg-danger/10 p-4 text-subhead text-danger">
          <CircleX aria-hidden className="mt-0.5 size-5 shrink-0" />
          <span>{otherMessage}</span>
        </p>
      )}

      <Button type="submit" variant="accent" size="lg" className="h-12 w-full" disabled={busy || !online}>
        {variant === 'refresh' && <RefreshCw aria-hidden data-icon="inline-start" className="size-5" />}
        <span className="text-headline">{variant === 'refresh' ? 'Atualizar agora' : 'Entrar com o e-Campus'}</span>
      </Button>

      <PrivacyNotice variant={variant} />
    </form>
  );
}
