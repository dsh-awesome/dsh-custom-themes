import * as React from 'react';
import { Button, IconUploadOutlineRegular, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client';

import {
  imageSource,
  imageTypes,
  isImage,
  isImageId,
  limits,
  type Backdrop,
  type Brand,
  type Hero,
  type ImageError,
  type Image,
} from '../../shared';
import { uploadImage } from '../lib/runtime';
import { text } from '../locale';

const accept = Object.values(imageTypes).join(',');

/** A thumbnail, an upload button and an address field for one image. */
function ImageField({ label, image, onChange }: { label: string; image: Image; onChange(image: Image): void }) {
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<ImageError | 'network'>();
  const picker = React.useRef<HTMLInputElement>(null);
  const uploaded = isImageId(image);
  const address = uploaded ? '' : image;
  const shown = image.trim() && isImage(image.trim()) ? new URL(imageSource(image.trim()), document.baseURI).href : '';

  async function pick(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBusy(true);
    setError(undefined);
    const result = await uploadImage(file);
    setBusy(false);
    if ('id' in result) onChange(result.id);
    else setError(result.error);
  }

  return (
    <div className="dsh-custom-themes-image">
      <span className="dsh-custom-themes-thumb" aria-hidden="true">
        {shown && <img src={shown} alt="" />}
      </span>
      <div className="dsh-custom-themes-image-controls">
        <div className="dsh-custom-themes-image-actions">
          <Button
            variant="outline"
            size="sm"
            icon={<IconUploadOutlineRegular size={13} />}
            disabled={busy}
            onClick={() => picker.current?.click()}
          >
            {busy ? text.decor.uploading : text.decor.upload}
          </Button>
          {image && (
            <Button variant="ghost" size="sm" onClick={() => onChange('')}>
              {text.decor.remove}
            </Button>
          )}
          <input ref={picker} type="file" accept={accept} hidden onChange={(event) => void pick(event)} />
        </div>
        <Input
          className="dsh-custom-themes-field"
          aria-label={text.decor.address(label)}
          aria-invalid={!isImage(address.trim())}
          spellCheck={false}
          placeholder={uploaded ? text.decor.uploaded : 'https://'}
          value={address}
          onChange={(event) => onChange(event.target.value)}
        />
        {!isImage(address.trim()) && (
          <p className="dsh-custom-themes-invalid" role="alert">
            {text.decor.invalidAddress}
          </p>
        )}
        {error && (
          <p className="dsh-custom-themes-invalid" role="alert">
            {text.imageErrors[error]}
          </p>
        )}
      </div>
    </div>
  );
}

function Range({
  label,
  value,
  max,
  unit,
  disabled,
  onChange,
}: {
  label: string;
  value: number;
  max: number;
  unit: string;
  disabled: boolean;
  onChange(value: number): void;
}) {
  return (
    <span className="dsh-custom-themes-range">
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={value}
        disabled={disabled}
        aria-label={label}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      <output>{value + unit}</output>
    </span>
  );
}

function Choices<Value extends string>({
  labelledBy,
  value,
  options,
  disabled,
  onChange,
}: {
  labelledBy: string;
  value: Value;
  options: Record<Value, string>;
  disabled?: boolean;
  onChange(value: Value): void;
}) {
  return (
    <span className="dsh-custom-themes-choices" role="radiogroup" aria-labelledby={labelledBy}>
      {(Object.keys(options) as Value[]).map((option) => (
        <Button
          key={option}
          variant="outline"
          size="sm"
          role="radio"
          aria-checked={value === option}
          disabled={disabled}
          onClick={() => onChange(option)}
        >
          {options[option]}
        </Button>
      ))}
    </span>
  );
}

function Row({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
  return (
    <div className="dsh-custom-themes-row" role="group" aria-labelledby={id}>
      <span id={id}>{label}</span>
      <div>{children}</div>
    </div>
  );
}

export function BackgroundAndLogo({
  backdrop,
  brand,
  hero,
  onBackdrop,
  onBrand,
  onHero,
}: {
  backdrop: Backdrop;
  brand: Brand;
  hero: Hero;
  onBackdrop(backdrop: Backdrop): void;
  onBrand(brand: Brand): void;
  onHero(hero: Hero): void;
}) {
  const id = 'dsh-custom-themes-decor';
  const set = (change: Partial<Backdrop>) => onBackdrop({ ...backdrop, ...change });
  const none = !backdrop.image.trim();
  return (
    <section className="dsh-custom-themes-card" aria-labelledby={id}>
      <header className="dsh-custom-themes-head">
        <div>
          <h3 id={id}>{text.decor.title}</h3>
          <p>{text.decor.hint}</p>
        </div>
      </header>
      <div className="dsh-custom-themes-group">
        <h4 id={id + '-background'}>{text.decor.background}</h4>
        <div className="dsh-custom-themes-rows" role="group" aria-labelledby={id + '-background'}>
          <Row id={id + '-background-image'} label={text.decor.image}>
            <ImageField
              label={text.decor.backgroundImage}
              image={backdrop.image}
              onChange={(image) => set({ image })}
            />
          </Row>
          <Row id={id + '-fit'} label={text.decor.fit}>
            <Choices
              labelledBy={id + '-fit'}
              value={backdrop.fit}
              options={text.decor.fits}
              disabled={none}
              onChange={(fit) => set({ fit })}
            />
          </Row>
          <Row id={id + '-blur'} label={text.decor.blur}>
            <Range
              label={text.decor.blur}
              value={backdrop.blur}
              max={50}
              unit="px"
              disabled={none}
              onChange={(blur) => set({ blur })}
            />
          </Row>
          <Row id={id + '-opacity'} label={text.decor.opacity}>
            <Range
              label={text.decor.opacity}
              value={backdrop.opacity}
              max={100}
              unit="%"
              disabled={none}
              onChange={(opacity) => set({ opacity })}
            />
          </Row>
        </div>
      </div>
      <div className="dsh-custom-themes-group">
        <h4 id={id + '-logo'}>{text.decor.logo}</h4>
        <div className="dsh-custom-themes-rows" role="group" aria-labelledby={id + '-logo'}>
          <Row id={id + '-logo-image'} label={text.decor.image}>
            <ImageField
              label={text.decor.logoImage}
              image={brand.image}
              onChange={(image) => onBrand({ ...brand, image })}
            />
          </Row>
          <Row id={id + '-name'} label={text.decor.name}>
            <span className="dsh-custom-themes-name">
              <Input
                className="dsh-custom-themes-field dsh-custom-themes-plain"
                aria-label={text.decor.name}
                maxLength={limits.name}
                placeholder={brand.image.trim() ? text.decor.namePlaceholderWithLogo : text.decor.namePlaceholder}
                value={brand.name}
                disabled={brand.hideName}
                onChange={(event) => onBrand({ ...brand, name: event.target.value })}
              />
              <span className="dsh-custom-themes-toggle">
                <span aria-hidden="true">{text.decor.hideName}</span>
                <Switch
                  label={text.decor.hideName}
                  checked={brand.hideName}
                  onChange={(hideName) => onBrand({ ...brand, hideName })}
                />
              </span>
            </span>
          </Row>
          <Row id={id + '-name-style'} label={text.decor.nameStyle}>
            <Choices
              labelledBy={id + '-name-style'}
              value={brand.nameStyle}
              options={text.decor.nameStyles}
              onChange={(nameStyle) => onBrand({ ...brand, nameStyle })}
            />
          </Row>
        </div>
      </div>
      <div className="dsh-custom-themes-group">
        <h4 id={id + '-home'}>{text.decor.home}</h4>
        <div className="dsh-custom-themes-rows" role="group" aria-labelledby={id + '-home'}>
          <Row id={id + '-home-image'} label={text.decor.icon}>
            <ImageField
              label={text.decor.homeImage}
              image={hero.image}
              onChange={(image) => onHero({ ...hero, image })}
            />
          </Row>
          <Row id={id + '-headline'} label={text.decor.headline}>
            <Input
              className="dsh-custom-themes-field dsh-custom-themes-plain"
              aria-label={text.decor.headline}
              maxLength={limits.headline}
              placeholder={text.decor.headlinePlaceholder}
              value={hero.headline}
              onChange={(event) => onHero({ ...hero, headline: event.target.value })}
            />
          </Row>
          <Row id={id + '-code'} label={text.decor.code}>
            <span className="dsh-custom-themes-toggle">
              <span aria-hidden="true">{text.decor.hideCode}</span>
              <Switch
                label={text.decor.hideCode}
                checked={hero.hideCode}
                onChange={(hideCode) => onHero({ ...hero, hideCode })}
              />
            </span>
          </Row>
        </div>
      </div>
    </section>
  );
}
