export function repository(fullName, options = {}) {
  const [owner, name] = fullName.split('/');
  return {
    id: 1, full_name: fullName, name, owner: { login:owner }, private:false, visibility:'public',
    fork:false, archived:false, default_branch:'main', description:'Fixture',
    language:'JavaScript', stargazers_count:1, forks_count:2,
    pushed_at:'2026-01-01T12:00:00Z', updated_at:'2026-01-02T12:00:00Z',
    ...options
  };
}
export function fork(fullName, options = {}) {
  return repository(fullName, { id:2, fork:true, parent:{id:1,full_name:'acme/widgets'}, ...options });
}
export function comparison(options = {}) {
  return {
    status:'diverged', ahead_by:2, behind_by:1, total_commits:2,
    commits:[
      { sha:'a'.repeat(40), commit:{message:'First commit\nmore details',author:{date:'2026-01-03T12:00:00Z'}},author:{login:'fixture'} },
      { sha:'b'.repeat(40), commit:{message:'Second commit',author:{date:'2026-01-04T12:00:00Z'}},author:null }
    ],
    ...options
  };
}
