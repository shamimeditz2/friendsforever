import React, { useMemo, useState } from 'react';
import { Edit2, Plus, Search, Upload, UserCheck, UserX, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { BLOOD_GROUPS, DEFAULT_PROFESSIONS, MemberPublic } from '../../types/ffa';
import {
  createMember,
  fetchMemberPrivateContact,
  generateNextMemberId,
  updateMember,
} from '../../lib/dbService';
import { formatReadableError, uploadFileToStorage } from '../../lib/uploadService';
import { getDhakaNowParts } from '../../lib/formatters';

export const MembersManager: React.FC = () => {
  const { user, userProfile, role, hasPermission } = useAuth();
  const { members } = useData();
  const { dateIso } = getDhakaNowParts();

  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MemberPublic | null>(null);
  const [saving, setSaving] = useState(false);
  const [photoProcessing, setPhotoProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [memberId, setMemberId] = useState('');
  const [name, setName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [photoURL, setPhotoURL] = useState('');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [schoolName, setSchoolName] = useState('Nazirgonj High School & Collage');
  const [professionChoice, setProfessionChoice] = useState('');
  const [customProfession, setCustomProfession] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [address, setAddress] = useState('');
  const [joinedAt, setJoinedAt] = useState(dateIso);
  const [publicVisibility, setPublicVisibility] = useState(true);
  const [contactPublic, setContactPublic] = useState(false);
  const [status, setStatus] = useState<'active' | 'inactive'>('active');

  const canManage = hasPermission('manage_members');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return members.filter(
      (m) =>
        !q ||
        m.name.toLowerCase().includes(q) ||
        (m.fatherName || '').toLowerCase().includes(q) ||
        m.memberId.toLowerCase().includes(q) ||
        m.profession.toLowerCase().includes(q) ||
        (m.bloodGroup || '').toLowerCase().includes(q)
    );
  }, [members, search]);

  const openCreate = async () => {
    setEditing(null);
    setError(null);
    const nextId = await generateNextMemberId();
    setMemberId(nextId);
    setName('');
    setFatherName('');
    setPhotoURL('');
    setPhotoFile(null);
    setSchoolName('Nazirgonj High School & Collage');
    setProfessionChoice('');
    setCustomProfession('');
    setBloodGroup('');
    setPhone('');
    setEmail('');
    setAddress('');
    setJoinedAt(dateIso);
    setPublicVisibility(true);
    setContactPublic(false);
    setStatus('active');
    setModalOpen(true);
  };

  const openEdit = async (m: MemberPublic) => {
    setEditing(m);
    setError(null);
    setMemberId(m.memberId);
    setName(m.name);
    setFatherName(m.fatherName || '');
    setPhotoURL(m.photoURL || '');
    setPhotoFile(null);
    setSchoolName(m.schoolName);
    const isPreset = (DEFAULT_PROFESSIONS as readonly string[]).includes(m.profession);
    if (isPreset) {
      setProfessionChoice(m.profession);
      setCustomProfession('');
    } else if (m.profession) {
      setProfessionChoice('Others');
      setCustomProfession(m.profession);
    } else {
      setProfessionChoice('');
      setCustomProfession('');
    }
    setBloodGroup(m.bloodGroup || '');
    setJoinedAt(m.joinedAt);
    setPublicVisibility(m.publicVisibility);
    setContactPublic(m.contactPublic);
    setStatus(m.status);
    setPhone('');
    setEmail('');
    setAddress('');
    setModalOpen(true);

    try {
      const priv = await fetchMemberPrivateContact(m.memberId);
      if (priv) {
        setPhone(priv.phone || '');
        setEmail(priv.email || '');
        setAddress(priv.address || '');
      }
    } catch {
      // ignore if missing
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setError(null);
    const finalProfession =
      professionChoice === 'Others' ? customProfession.trim() || 'Others' : professionChoice.trim();
    if (!finalProfession) {
      setError('Please select a profession.');
      return;
    }

    setSaving(true);
    try {
      let finalPhoto = photoURL.trim();
      if (photoFile) {
        finalPhoto = await uploadFileToStorage(photoFile, 'media/members', 'image');
      }

      const actor = {
        uid: user.uid,
        name: userProfile?.name || user.displayName || 'Staff',
        email: user.email || '',
        role: (role === 'super_admin' || role === 'admin' || role === 'moderator' ? role : 'moderator') as 'super_admin' | 'admin' | 'moderator',
      };

      if (editing) {
        await updateMember(actor, editing.memberId, editing, {
          name,
          fatherName,
          photoURL: finalPhoto,
          schoolName,
          profession: finalProfession,
          bloodGroup,
          phone,
          email,
          address,
          joinedAt,
          publicVisibility,
          contactPublic,
          status,
        });
      } else {
        await createMember(actor, {
          memberId,
          name,
          fatherName,
          photoURL: finalPhoto,
          schoolName,
          profession: finalProfession,
          bloodGroup,
          phone,
          email,
          address,
          joinedAt,
          publicVisibility,
          contactPublic,
        });
      }
      setModalOpen(false);
    } catch (err) {
      setError(formatReadableError(err, 'Failed to save member.'));
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (m: MemberPublic) => {
    if (!user || !canManage) return;
    const actor = {
      uid: user.uid,
      name: userProfile?.name || user.displayName || 'Staff',
      email: user.email || '',
      role: (role === 'super_admin' || role === 'admin' || role === 'moderator' ? role : 'moderator') as 'super_admin' | 'admin' | 'moderator',
    };
    const priv = await fetchMemberPrivateContact(m.memberId);
    await updateMember(actor, m.memberId, m, {
      name: m.name,
      fatherName: m.fatherName || '',
      photoURL: m.photoURL,
      schoolName: m.schoolName,
      profession: m.profession,
      bloodGroup: m.bloodGroup || '',
      phone: priv?.phone || '',
      email: priv?.email || '',
      address: priv?.address || '',
      joinedAt: m.joinedAt,
      publicVisibility: m.publicVisibility,
      contactPublic: m.contactPublic,
      status: m.status === 'active' ? 'inactive' : 'active',
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-[#172D25]">
            Member Management · সদস্য ব্যবস্থাপনা
          </h1>
          <p className="text-xs text-[#172D25]/65 mt-0.5">
            Auto-generated IDs (FFA-001...) with strict PII isolation for phone, email, and address.
          </p>
        </div>
        {canManage && (
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add Member
          </button>
        )}
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 p-4">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#172D25]/45 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by ID, name, father's name, profession, or blood group..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-[#075B43]/20 text-sm"
          />
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#075B43]/12 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-[#F3F7F4] text-xs text-[#172D25]/70">
              <tr>
                <th className="text-left px-5 py-3">Member ID</th>
                <th className="text-left px-4 py-3">Name, Father & School</th>
                <th className="text-left px-4 py-3">Profession</th>
                <th className="text-left px-4 py-3">Blood Group</th>
                <th className="text-left px-4 py-3">Public Profile</th>
                <th className="text-left px-4 py-3">Status</th>
                <th className="text-right px-5 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#075B43]/10">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-[#172D25]/60">
                    No members found. Click "Add Member" to register SSC Batch 2017 classmates.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.memberId} className="hover:bg-[#F3F7F4]/50">
                    <td className="px-5 py-3.5 font-mono-num font-bold text-[#075B43]">
                      {m.memberId}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-[#172D25]">{m.name}</p>
                      {m.fatherName && (
                        <p className="text-xs text-[#172D25]/70">Father: {m.fatherName}</p>
                      )}
                      <p className="text-xs text-[#172D25]/55">{m.schoolName}</p>
                    </td>
                    <td className="px-4 py-3.5 text-xs">{m.profession}</td>
                    <td className="px-4 py-3.5 text-xs font-bold">
                      {m.bloodGroup ? (
                        <span className="inline-block px-2 py-0.5 rounded-md bg-red-50 text-red-700 border border-red-200">
                          {m.bloodGroup}
                        </span>
                      ) : (
                        <span className="text-[#172D25]/40">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-xs">
                      {m.publicVisibility ? 'Visible' : 'Hidden'} ·{' '}
                      {m.contactPublic ? 'Contact Public' : 'PII Private'}
                    </td>
                    <td className="px-4 py-3.5 text-xs font-bold">
                      <span className={m.status === 'active' ? 'text-[#075B43]' : 'text-red-700'}>
                        {m.status.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-3.5 text-right space-x-2 whitespace-nowrap">
                      {canManage && (
                        <>
                          <button
                            onClick={() => openEdit(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#075B43]/20 text-xs font-medium text-[#075B43] hover:bg-[#F3F7F4]"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            Edit
                          </button>
                          <button
                            onClick={() => handleToggleStatus(m)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#075B43]/20 text-xs font-medium text-[#172D25]/80 hover:bg-[#F3F7F4]"
                          >
                            {m.status === 'active' ? (
                              <>
                                <UserX className="w-3.5 h-3.5 text-amber-700" />
                                Deactivate
                              </>
                            ) : (
                              <>
                                <UserCheck className="w-3.5 h-3.5 text-[#075B43]" />
                                Activate
                              </>
                            )}
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold text-[#172D25]">
                {editing ? `Edit Member (${editing.memberId})` : `Add New Member (${memberId})`}
              </h2>
              <button onClick={() => setModalOpen(false)} className="p-2 rounded-xl hover:bg-[#F3F7F4]">
                <X className="w-5 h-5" />
              </button>
            </div>

            {error && <p className="text-xs text-red-700 bg-red-50 rounded-xl p-3">{error}</p>}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold mb-1">Member ID</label>
                  <input
                    type="text"
                    value={memberId}
                    disabled
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/15 bg-[#F3F7F4] text-sm font-mono-num"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Father&apos;s Name (পিতার নাম)</label>
                  <input
                    type="text"
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="e.g. Md. Abdul Karim"
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Blood Group (রক্তের গ্রুপ)</label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="">-- Select Blood Group --</option>
                    {BLOOD_GROUPS.map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">School Name (SSC 2017) *</label>
                  <input
                    type="text"
                    required
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Profession *</label>
                  <select
                    required
                    value={professionChoice}
                    onChange={(e) => setProfessionChoice(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  >
                    <option value="">-- Select Profession --</option>
                    {DEFAULT_PROFESSIONS.map((prof) => (
                      <option key={prof} value={prof}>
                        {prof}
                      </option>
                    ))}
                  </select>
                  {professionChoice === 'Others' && (
                    <input
                      type="text"
                      value={customProfession}
                      onChange={(e) => setCustomProfession(e.target.value)}
                      placeholder="Specify profession (optional, leave blank for Others)"
                      className="w-full mt-2 px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm"
                    />
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 p-4 rounded-xl bg-[#F3F7F4]">
                <div>
                  <label className="block text-xs font-semibold mb-1">Phone (Private by default)</label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Email (Private by default)</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1">Joining Date</label>
                  <input
                    type="date"
                    required
                    value={joinedAt}
                    onChange={(e) => setJoinedAt(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  />
                </div>
                <div className="sm:col-span-3">
                  <label className="block text-xs font-semibold mb-1">Address (Strictly Private)</label>
                  <input
                    type="text"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-[#075B43]/20 text-sm bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                  <label className="flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl border border-dashed border-[#075B43]/30 bg-[#F3F7F4]/60 hover:bg-[#F3F7F4] text-xs font-medium cursor-pointer">
                    <Upload className="w-4 h-4 text-[#075B43]" />
                    <span className="truncate">
                      {photoProcessing
                        ? 'Processing image...'
                        : photoFile
                          ? photoFile.name
                          : 'Upload Profile Image (Max 250 KB)'}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0] || null;
                        e.target.value = '';
                        if (!file) return;
                        setError(null);
                        setPhotoFile(file);
                        setPhotoProcessing(true);
                        try {
                          const compressed = await uploadFileToStorage(file, 'media/members', 'image');
                          setPhotoURL(compressed);
                          setPhotoFile(null);
                        } catch (err) {
                          setPhotoFile(null);
                          setError(formatReadableError(err, 'Could not process image.'));
                        } finally {
                          setPhotoProcessing(false);
                        }
                      }}
                    />
                  </label>
                  <input
                    type="text"
                    value={photoURL.startsWith('data:') ? '' : photoURL}
                    onChange={(e) => setPhotoURL(e.target.value)}
                    placeholder={photoURL.startsWith('data:') ? 'Image ready (compressed)' : 'Or paste photo URL...'}
                    className="w-full px-3 py-2.5 rounded-xl border border-[#075B43]/20 text-xs"
                  />
                </div>
                {photoURL && (
                  <div className="flex items-center gap-3 p-2.5 rounded-xl bg-[#F3F7F4] border border-[#075B43]/10">
                    <img
                      src={photoURL}
                      alt="Member preview"
                      className="w-11 h-11 rounded-full object-cover border border-[#075B43]/20"
                    />
                    <span className="text-xs text-[#075B43] font-medium flex-1">
                      Photo ready to save
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setPhotoURL('');
                        setPhotoFile(null);
                      }}
                      className="text-xs text-red-700 hover:underline px-2 py-1"
                    >
                      Remove
                    </button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-6 text-xs">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={publicVisibility}
                    onChange={(e) => setPublicVisibility(e.target.checked)}
                    className="accent-[#075B43]"
                  />
                  Show profile in public Member Directory
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={contactPublic}
                    onChange={(e) => setContactPublic(e.target.checked)}
                    className="accent-[#075B43]"
                  />
                  Allow public phone/email visibility
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-3 border-t border-[#075B43]/10">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-[#075B43]/20 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving || photoProcessing}
                  className="px-5 py-2 rounded-xl bg-[#075B43] text-white text-sm font-semibold hover:bg-[#15966B] disabled:opacity-50"
                >
                  {saving ? 'Saving...' : photoProcessing ? 'Processing Photo...' : 'Save Member'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
