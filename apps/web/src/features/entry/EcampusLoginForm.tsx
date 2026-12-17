import { isValidCpf, type ErrorCode } from '@easy-grades/core';
import { Eye, EyeOff, RefreshCw, ShieldCheck } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { ATTENTION_STYLE } from '@/components/state-style';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  onSubmit: (input: LoginInput) => void;
}

const FIELD = 'h-12 text-body md:text-body';

export function EcampusLoginForm({ variant, busy, online, error, onSubmit }: EcampusLoginFormProps) {
  const id = useId();
  const [cpf, setCpf] = useState('');
  const [senha, setSenha] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [ephemeral, setEphemeral] = useState(false);
  const [cpfError, setCpfError] = useState<string | null>(null);

  const passwordError = error?.code === 'ECAMPUS_AUTH' ? error.message : null;
  const lockError = error?.code === 'ECAMPUS_LOCK_GUARD' ? error.message : null;
  const otherError = error && !passwordError && !lockError ? error.message : null;
  const AttentionIcon = ATTENTION_STYLE.icon;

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
      {lockError && (
        <p role="alert" className={cn('flex gap-2.5 rounded-group p-4 text-subhead', ATTENTION_STYLE.badge)}>
          <AttentionIcon aria-hidden className={cn('mt-0.5 size-5 shrink-0', ATTENTION_STYLE.iconColor)} />
          <span>{lockError}</span>
        </p>
      )}

      <div className="grid gap-2">
        <Label htmlFor={`${id}-cpf`} className="text-subhead">
          CPF
        </Label>
        <Input
          id={`${id}-cpf`}
          name="username"
          className={FIELD}
          autoComplete="username"
          inputMode="numeric"
          value={cpf}
          onChange={(event) => setCpf(formatCpf(event.target.value))}
          aria-invalid={cpfError ? true : undefined}
          aria-describedby={cpfError ? `${id}-cpf-error` : undefined}
          disabled={busy}
        />
        {cpfError && (
          <p id={`${id}-cpf-error`} className="pl-4 text-footnote text-danger">
            {cpfError}
          </p>
        )}
      </div>

      <div className="grid gap-2">
        <Label htmlFor={`${id}-senha`} className="text-subhead">
          Senha do e-Campus
        </Label>
        <div className="relative">
          <Input
            id={`${id}-senha`}
            name="password"
            type={showPassword ? 'text' : 'password'}
            className={cn(FIELD, 'pr-12')}
            autoComplete="current-password"
            value={senha}
            onChange={(event) => setSenha(event.target.value)}
            aria-invalid={passwordError ? true : undefined}
            aria-describedby={passwordError ? `${id}-senha-error` : undefined}
            disabled={busy}
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="absolute top-1/2 right-1 size-11 -translate-y-1/2 text-ink-muted"
            aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
            onClick={() => setShowPassword((shown) => !shown)}
          >
            {showPassword ? <EyeOff aria-hidden className="size-5" /> : <Eye aria-hidden className="size-5" />}
          </Button>
        </div>
        {passwordError && (
          <p id={`${id}-senha-error`} className="pl-4 text-footnote text-danger">
            {passwordError}
          </p>
        )}
      </div>

      {variant === 'entry' && (
        <div className="flex items-start gap-3">
          <Checkbox
            id={`${id}-efemero`}
            className="mt-0.5 size-5"
            checked={ephemeral}
            onCheckedChange={(checked) => setEphemeral(checked === true)}
            aria-describedby={`${id}-efemero-ajuda`}
            disabled={busy}
          />
          <div className="grid gap-0.5">
            <Label htmlFor={`${id}-efemero`} className="text-subhead font-normal">
              Não salvar neste aparelho
            </Label>
            <p id={`${id}-efemero-ajuda`} className="text-footnote text-ink-muted">
              Para computador compartilhado: os dados somem ao fechar a aba.
            </p>
          </div>
        </div>
      )}

      {otherError && (
        <p role="alert" className="rounded-group bg-danger/10 p-4 text-subhead text-danger">
          {otherError}
        </p>
      )}

      <Button type="submit" variant="accent" size="lg" className="h-12 w-full" disabled={busy || !online}>
        {variant === 'refresh' && <RefreshCw aria-hidden data-icon="inline-start" className="size-5" />}
        <span className="text-headline">{variant === 'refresh' ? 'Atualizar agora' : 'Entrar com o e-Campus'}</span>
      </Button>

      <p className="flex gap-2.5 text-footnote text-ink-muted">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          Sua senha vai direto ao e-Campus e não fica guardada. A UFAM não autoriza apps de terceiros: use por sua conta.{' '}
          <a href="#/privacidade" className="font-semibold text-pen-ink underline-offset-2 hover:underline">
            Como tratamos seus dados
          </a>
        </span>
      </p>
    </form>
  );
}
