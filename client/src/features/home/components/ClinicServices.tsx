import { type Service } from '@future/shared';
import { ArrowLeft, Syringe, Zap } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ProgramInterest } from '../../../components/ProgramInterest';
import { formatPrice } from '../../../lib/api';
import {
  clinicServiceArtwork,
  clinicServiceRank,
  clinicServiceTitle,
} from '../../../lib/clinic-presentation';
import { SCULPTING_DEVICES, SCULPTING_INJECTIONS } from '../../../lib/clinic-sculpting';

const serviceNumbers = new Intl.NumberFormat('ar-EG-u-nu-latn');

export function ClinicServices({
  services,
  demoPrices,
}: {
  services: Service[];
  demoPrices: boolean;
}) {
  const [interest, setInterest] = useState<Service | null>(null);
  const orderedServices = [...services].sort(
    (a, b) => clinicServiceRank(a.id) - clinicServiceRank(b.id),
  );
  const featuredService = services.find((service) => service.featured);

  return (
    <section
      className="clinic-services"
      id="clinic-services"
      aria-labelledby="clinic-services-title"
    >
      <header className="clinic-section-heading">
        <div>
          <h2 id="clinic-services-title">خدمات العيادة</h2>
          <p>اختاري البداية المناسبة ليكِ.</p>
        </div>
        <Link to="/programs" className="clinic-section-link">
          كل البرامج <ArrowLeft size={19} aria-hidden="true" />
        </Link>
      </header>

      {orderedServices.length ? (
        <ul className="clinic-service-list" role="list">
          {orderedServices.map((service) => {
            const isConsultation = service.id === 'nutrition';
            const isMonthly = service.id === 'monthly';
            const isProgram = (isMonthly || service === featuredService) && !isConsultation;
            const artwork = clinicServiceArtwork.get(service.id);
            const title = clinicServiceTitle(service.title);
            const duration = serviceNumbers.format(service.duration);

            return (
              <li
                key={service.id}
                className={`clinic-service${artwork ? ' has-art' : ''}${isMonthly ? ' is-monthly' : ''}${isConsultation ? ' is-consultation' : ''}`}
              >
                {artwork && (
                  <img
                    className="clinic-service-art"
                    src={artwork}
                    alt=""
                    loading="lazy"
                    decoding="async"
                  />
                )}
                <div className="clinic-service-copy">
                  {isConsultation && <p className="clinic-service-badge">لأول زيارة</p>}
                  {isMonthly && (
                    <p className="clinic-service-badge is-monthly-badge">باقة شهرية متكاملة</p>
                  )}
                  <h3>{title}</h3>
                  <p className="clinic-service-duration">
                    {service.sessions > 1 && (
                      <>
                        <span>
                          {serviceNumbers.format(service.sessions)}{' '}
                          {service.sessions > 10 || service.sessions === 2 ? 'جلسة' : 'جلسات'}
                        </span>
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    <span>
                      {duration} دقيقة{service.sessions > 1 && ' للجلسة'}
                    </span>
                  </p>
                </div>

                <div className="clinic-service-footer">
                  <p
                    className={`clinic-service-price${service.price === null ? ' is-unpriced' : ''}`}
                  >
                    <bdi>
                      {service.price === null
                        ? formatPrice(service.price)
                        : serviceNumbers.format(service.price)}
                    </bdi>
                    {service.price !== null && <span>ج.م</span>}
                  </p>
                  <div className="clinic-service-actions">
                    {isProgram ? (
                      <button
                        type="button"
                        className="clinic-service-action"
                        onClick={() => setInterest(service)}
                      >
                        طلب البرنامج <ArrowLeft size={19} aria-hidden="true" />
                      </button>
                    ) : (
                      <Link className="clinic-service-action" to={'/booking?service=' + service.id}>
                        {isConsultation
                          ? 'احجزي الكشف'
                          : service.id === 'followup'
                            ? 'احجزي الإعادة'
                            : 'طلب موعد'}{' '}
                        <ArrowLeft size={19} aria-hidden="true" />
                      </Link>
                    )}
                    <Link
                      className="clinic-service-details"
                      to={'/programs/' + service.slug}
                      aria-label={`تفاصيل ${title}`}
                    >
                      التفاصيل
                    </Link>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      ) : (
        <p>
          تواصلي معنا للتعرّف على{' '}
          <Link className="clinic-section-link" to="/contact">
            الخدمات المتاحة
          </Link>
          .
        </p>
      )}

      {demoPrices && services.some((service) => service.price !== null) && (
        <p className="clinic-service-demo">الأسعار توضيحية</p>
      )}

      <section className="clinic-sculpting-box" aria-labelledby="clinic-sculpting-title">
        <div className="clinic-sculpting-head">
          <div className="clinic-sculpting-head-copy">
            <span className="clinic-sculpting-eyebrow">تنسيق القوام وعلاج الدهون الموضعية</span>
            <h3 id="clinic-sculpting-title">جلسات التفتيت والحقن الموضعية بالعيادة</h3>
            <p className="clinic-sculpting-sub">
              بجانب نظامكِ الغذائي، نساعدكِ في المناطق العنيدة بأحدث أجهزة التفتيت وشد العضلات —
              اضغطي على أي تقنية لمعرفة التفاصيل.
            </p>
          </div>
          <Link className="clinic-sculpting-all" to="/programs#body-sculpting">
            <span>استعراض الكل</span>
            <ArrowLeft size={16} aria-hidden="true" />
          </Link>
        </div>

        <div className="clinic-sculpting-lanes">
          <div className="clinic-sculpting-lane is-injections">
            <span className="clinic-sculpting-group-label">الحقن الموضعية</span>
            <div className="clinic-sculpting-pills is-two">
              {SCULPTING_INJECTIONS.map((item) => (
                <Link key={item.id} to={`/programs#${item.hash}`} className="clinic-sculpting-pill">
                  <span className="clinic-sculpting-pill-icon" aria-hidden="true">
                    <Syringe size={15} />
                  </span>
                  <span className="clinic-sculpting-pill-text">{item.name}</span>
                  <ArrowLeft className="clinic-sculpting-pill-arrow" size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>

          <div className="clinic-sculpting-lane is-devices">
            <span className="clinic-sculpting-group-label">أجهزة التفتيت والشد</span>
            <div className="clinic-sculpting-pills is-three">
              {SCULPTING_DEVICES.map((item) => (
                <Link key={item.id} to={`/programs#${item.hash}`} className="clinic-sculpting-pill">
                  <span className="clinic-sculpting-pill-icon" aria-hidden="true">
                    <Zap size={15} />
                  </span>
                  <span className="clinic-sculpting-pill-text">
                    {item.id === 'p333' ? 'جهاز P333 للعضلات' : item.name}
                  </span>
                  <ArrowLeft className="clinic-sculpting-pill-arrow" size={15} aria-hidden="true" />
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <ProgramInterest program={interest} onClose={() => setInterest(null)} />
    </section>
  );
}
